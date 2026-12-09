import type { IncomingMessage, ServerResponse } from "node:http";
import type { AgentCapability } from "./agent-authorization.js";
import type {
  SocialAgentAuthorizationInput,
  SocialAgentAuthorizationResult,
} from "./social-agent-authorization.js";

type HttpAuthorizationInput = Pick<
  SocialAgentAuthorizationInput,
  "assertion" | "sessionSecret" | "grantId" | "agentId" | "capability" | "worldId" | "resourceId"
>;

export interface AgentAuthorizationHttpOptions {
  enabled: boolean;
  sessionSecret: string;
  rateLimiter: { allow(key: string): boolean | Promise<boolean> };
  concurrencyLimiter: { acquire(key: string): Promise<null | (() => Promise<void>)> };
  authorize(input: HttpAuthorizationInput): Promise<SocialAgentAuthorizationResult>;
  /** Total time allowed to receive the request body; defaults to 10 seconds. */
  bodyTimeoutMs?: number;
  /** Maximum time the gateway waits for authorization; defaults to 15 seconds. */
  authorizationTimeoutMs?: number;
}

const MAX_BODY_BYTES = 16_384;
const DEFAULT_BODY_TIMEOUT_MS = 10_000;
const MAX_BODY_TIMEOUT_MS = 60_000;
const DEFAULT_AUTHORIZATION_TIMEOUT_MS = 15_000;
const MAX_AUTHORIZATION_TIMEOUT_MS = 60_000;
const ALLOWED_KEYS = new Set([
  "assertion", "grantId", "agentId", "capability", "worldId", "resourceId",
]);

function respond(res: ServerResponse, status: number, body: Record<string, unknown>): void {
  res.writeHead(status, {
    "content-type": "application/json",
    "cache-control": "no-store",
  });
  res.end(JSON.stringify(body));
}

/**
 * Creates the internal Social-agent authorization HTTP boundary.
 * Dependencies are injected so the exact HTTP behavior can be tested without
 * opening a database connection or importing the world server's side effects.
 */
export function createAgentAuthorizationHttpHandler(options: AgentAuthorizationHttpOptions) {
  let draining = false;
  let activeRequests = 0;
  let notifyIdle: (() => void) | undefined;

  const handle = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    if (!options.enabled || options.sessionSecret.length < 32) {
      respond(res, 503, { error: "agent_authorization_not_configured" });
      return;
    }

    if (req.method !== "POST") {
      res.writeHead(405, {
        "content-type": "application/json",
        "cache-control": "no-store",
        allow: "POST",
      });
      res.end(JSON.stringify({ error: "method_not_allowed" }));
      return;
    }

    let releaseConcurrency: (() => Promise<void>) | undefined;
    // If authorization outlives the HTTP deadline, its lease must remain held
    // until the underlying operation actually settles. A Promise.race alone
    // must never free capacity while work is still running.
    let concurrencyReleaseTransferred = false;
    try {
      // Use the TCP peer address, never caller-controlled forwarding headers.
      // The limiter may use a shared store; failures are handled fail-closed below.
      const peerAddress = req.socket.remoteAddress || "unknown";
      if (!await options.rateLimiter.allow(peerAddress)) {
        respond(res, 429, { error: "agent_authorization_rate_limited" });
        return;
      }

      releaseConcurrency = await options.concurrencyLimiter.acquire(peerAddress) || undefined;
      if (!releaseConcurrency) {
        respond(res, 429, { error: "agent_authorization_concurrency_limited" });
        return;
      }

      if ((req.headers["content-type"] || "").split(";")[0].trim().toLowerCase() !== "application/json")
        throw new Error("invalid_request");

      const rawContentLength = req.headers["content-length"];
      if (rawContentLength !== undefined &&
          (!/^\d+$/.test(rawContentLength) || !Number.isSafeInteger(Number(rawContentLength)) ||
           Number(rawContentLength) > MAX_BODY_BYTES)) throw new Error("invalid_request");

      const bodyTimeoutMs = options.bodyTimeoutMs ?? DEFAULT_BODY_TIMEOUT_MS;
      if (!Number.isSafeInteger(bodyTimeoutMs) || bodyTimeoutMs < 100 ||
          bodyTimeoutMs > MAX_BODY_TIMEOUT_MS) throw new Error("invalid_configuration");

      const chunks: Buffer[] = [];
      let bodySize = 0;
      const bodyRead = (async () => {
        for await (const chunk of req) {
          const bytes = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
          bodySize += bytes.length;
          if (bodySize > MAX_BODY_BYTES) throw new Error("invalid_request");
          chunks.push(bytes);
        }
      })();
      let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
      const timedOut = new Promise<boolean>(resolve => {
        timeoutHandle = setTimeout(() => resolve(true), bodyTimeoutMs);
      });
      const completed = bodyRead.then(() => false);
      let bodyTimedOut: boolean;
      try {
        bodyTimedOut = await Promise.race([completed, timedOut]);
      } finally {
        if (timeoutHandle) clearTimeout(timeoutHandle);
      }
      if (bodyTimedOut) {
        res.shouldKeepAlive = false;
        res.writeHead(408, {
          "content-type": "application/json",
          "cache-control": "no-store",
          connection: "close",
        });
        res.end(JSON.stringify({ error: "request_body_timeout" }), () => req.destroy());
        return;
      }

      let body: Record<string, unknown>;
      try {
        const parsed: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
          throw new Error("invalid_request");
        body = parsed as Record<string, unknown>;
      } catch {
        throw new Error("invalid_request");
      }

      const validIdentifier = (value: unknown): value is string =>
        typeof value === "string" && value.trim().length > 0 && value.length <= 256;
      const validCapability = (value: unknown): value is AgentCapability =>
        typeof value === "string" && [
          "conversation.respond", "avatar.animate", "world.read", "world.interact",
          "world.navigate", "commerce.quote", "commerce.purchase", "social.message", "social.call",
        ].includes(value);

      if (Object.keys(body).some(key => !ALLOWED_KEYS.has(key)) ||
          typeof body.assertion !== "string" || body.assertion.trim().length === 0 ||
          body.assertion.length > 8192 ||
          !validIdentifier(body.grantId) || !validIdentifier(body.agentId) ||
          !validIdentifier(body.worldId) || !validCapability(body.capability) ||
          (body.resourceId !== undefined && !validIdentifier(body.resourceId))) {
        throw new Error("invalid_request");
      }

      const authorizationTimeoutMs = options.authorizationTimeoutMs ?? DEFAULT_AUTHORIZATION_TIMEOUT_MS;
      if (!Number.isSafeInteger(authorizationTimeoutMs) || authorizationTimeoutMs < 100 ||
          authorizationTimeoutMs > MAX_AUTHORIZATION_TIMEOUT_MS) throw new Error("invalid_configuration");

      // Normalize rejection so a late failure after the HTTP timeout is always
      // observed and cannot become an unhandled promise rejection.
      const authorizationWork = options.authorize({
        assertion: body.assertion,
        sessionSecret: options.sessionSecret,
        grantId: body.grantId,
        agentId: body.agentId,
        capability: body.capability as AgentCapability,
        worldId: body.worldId,
        ...(body.resourceId === undefined ? {} : { resourceId: body.resourceId as string }),
      }).then(
        result => ({ kind: "completed" as const, result }),
        error => ({ kind: "failed" as const, error }),
      );

      let authorizationTimer: ReturnType<typeof setTimeout> | undefined;
      const authorizationDeadline = new Promise<{ kind: "timed_out" }>(resolve => {
        authorizationTimer = setTimeout(() => resolve({ kind: "timed_out" }), authorizationTimeoutMs);
      });
      let authorizationOutcome: Awaited<typeof authorizationWork> | { kind: "timed_out" };
      try {
        authorizationOutcome = await Promise.race([authorizationWork, authorizationDeadline]);
      } finally {
        if (authorizationTimer) clearTimeout(authorizationTimer);
      }

      if (authorizationOutcome.kind === "timed_out") {
        // The authorization pipeline does not yet expose cancellable database
        // operations. Keep the distributed lease until it really settles;
        // this bounds client wait time without allowing hidden work to escape
        // concurrency accounting. A hard execution kill requires DB-side
        // statement/transaction deadlines and is a separate production gate.
        concurrencyReleaseTransferred = true;
        respond(res, 504, { error: "agent_authorization_timeout" });
        // Keep the handler in-flight until the underlying operation settles.
        // Graceful shutdown can then drain it before closing the database pool.
        try {
          await authorizationWork;
        } finally {
          try { await releaseConcurrency?.(); }
          catch { console.error("agent_authorization_concurrency_release_failed"); }
        }
        return;
      }
      if (authorizationOutcome.kind === "failed") throw authorizationOutcome.error;
      const result = authorizationOutcome.result;

      if (!result.authenticated) {
        respond(res, 401, { error: "unauthorized" });
        return;
      }

      const decision = result.authorization.decision;
      respond(res, decision.allowed ? 200 : 403, {
        authenticated: true,
        allowed: decision.allowed,
        decisionCode: decision.code,
      });
    } catch (error) {
      const invalid = error instanceof Error &&
        error.message.startsWith("Invalid Social agent authorization request");
      const malformed = error instanceof Error && error.message === "invalid_request";
      respond(res, malformed || invalid ? 400 : 503, {
        error: malformed || invalid ? "invalid_request" : "agent_authorization_unavailable",
      });
    } finally {
      if (releaseConcurrency && !concurrencyReleaseTransferred) {
        try {
          await releaseConcurrency();
        } catch {
          // The lease expires automatically if release cannot reach PostgreSQL.
          console.error("agent_authorization_concurrency_release_failed");
        }
      }
    }
  };

  const wrapped = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
    if (draining) {
      respond(res, 503, { error: "agent_authorization_draining" });
      return;
    }
    activeRequests += 1;
    try {
      await handle(req, res);
    } finally {
      activeRequests -= 1;
      if (activeRequests === 0) notifyIdle?.();
    }
  };

  return Object.assign(wrapped, {
    /**
     * Stop admitting new requests and wait for all active HTTP/auth operations.
     * Returns false when the bounded drain deadline expires.
     */
    async drain(timeoutMs = 10_000): Promise<boolean> {
      if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 0)
        throw new TypeError("A non-negative integer drain timeout is required.");
      draining = true;
      if (activeRequests === 0) return true;

      let timeoutHandle: ReturnType<typeof setTimeout> | undefined;
      try {
        return await Promise.race([
          new Promise<boolean>(resolve => {
            notifyIdle = () => resolve(true);
            if (activeRequests === 0) notifyIdle();
          }),
          new Promise<boolean>(resolve => {
            timeoutHandle = setTimeout(() => resolve(false), timeoutMs);
          }),
        ]);
      } finally {
        if (timeoutHandle) clearTimeout(timeoutHandle);
        notifyIdle = undefined;
      }
    },
  });
}
