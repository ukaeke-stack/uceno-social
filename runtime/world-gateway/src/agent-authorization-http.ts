import type { IncomingMessage, ServerResponse } from "node:http";
import type { AgentCapability } from "./agent-authorization.js";
import type {
  SocialAgentAuthorizationInput,
  SocialAgentAuthorizationResult,
} from "./social-agent-authorization.js";

type ConcurrencyLeaseRelease = (() => Promise<void>) & { lost?: Promise<Error> };

type HttpAuthorizationInput = Pick<
  SocialAgentAuthorizationInput,
  "assertion" | "sessionSecret" | "grantId" | "agentId" | "capability" | "worldId" | "resourceId"
> & { signal: AbortSignal };


export interface AgentAuthorizationHttpOptions {
  enabled: boolean;
  sessionSecret: string;
  rateLimiter: { allow(key: string): boolean | Promise<boolean> };
  concurrencyLimiter: { acquire(key: string): Promise<null | ConcurrencyLeaseRelease> };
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
  return async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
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

    let releaseConcurrency: ConcurrencyLeaseRelease | undefined;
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
      const authorizationController = new AbortController();
      const authorizationWork = options.authorize({
        signal: authorizationController.signal,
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
      type AuthorizationOutcome =
        | Awaited<typeof authorizationWork>
        | { kind: "timed_out" }
        | { kind: "lease_lost"; error: Error };
      let authorizationOutcome: AuthorizationOutcome;
      try {
        const leaseLost = releaseConcurrency.lost?.then(error => ({
          kind: "lease_lost" as const, error,
        }));
        authorizationOutcome = leaseLost
          ? await Promise.race([authorizationWork, authorizationDeadline, leaseLost])
          : await Promise.race([authorizationWork, authorizationDeadline]);
      } finally {
        if (authorizationTimer) clearTimeout(authorizationTimer);
      }

      if (authorizationOutcome.kind === "lease_lost") {
        authorizationController.abort(new Error("agent_authorization_lease_lost"));
        // The DB no longer confirms both admission rows. Stop trusting this
        // request's admission and retain local cleanup responsibility until
        // the still-running authorization promise settles.
        concurrencyReleaseTransferred = true;
        void authorizationWork.then(async () => {
          try { await releaseConcurrency?.(); }
          catch { console.error("agent_authorization_concurrency_release_failed"); }
        });
        respond(res, 503, { error: "agent_authorization_capacity_lease_lost" });
        return;
      }

      if (authorizationOutcome.kind === "timed_out") {
        authorizationController.abort(new Error("agent_authorization_timeout"));
        // The authorization pipeline does not yet expose cancellable database
        // operations. Keep the distributed lease until it really settles;
        // this bounds client wait time without allowing hidden work to escape
        // concurrency accounting. A hard execution kill requires DB-side
        // statement/transaction deadlines and is a separate production gate.
        concurrencyReleaseTransferred = true;
        void authorizationWork.then(async () => {
          try { await releaseConcurrency?.(); }
          catch { console.error("agent_authorization_concurrency_release_failed"); }
        });
        respond(res, 504, { error: "agent_authorization_timeout" });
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
}
