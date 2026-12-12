import {
  consumeSocialSessionAssertion,
  type AuthenticatedSocialAgentSession,
} from "./authenticated-social-session.js";
import type { AgentSessionAssertionReplayStore } from "./agent-session-assertion-replay-postgres.js";
import {
  authorizeAuthenticatedAgentRequest,
  type AuthenticatedAgentDecision,
} from "./agent-request-authorization.js";
import type { AgentPermissionGrantStore } from "./agent-grants-postgres.js";
import type { AgentConsentStore } from "./agent-consent-postgres.js";
import type { AgentAuthorizationAuditEvent, AgentCapability } from "./agent-authorization.js";

export interface SocialAgentAuthorizationInput {
  assertion: string;
  sessionSecret: string;
  replayStore: AgentSessionAssertionReplayStore;
  grantStore: AgentPermissionGrantStore;
  consentStore: AgentConsentStore;
  auditWriter: (event: AgentAuthorizationAuditEvent) => Promise<void>;
  grantId: string;
  agentId: string;
  capability: AgentCapability;
  worldId: string;
  resourceId?: string;
  now?: Date;
  signal?: AbortSignal;
  transactionalAuthorize?: (request: import("./agent-request-authorization.js").AuthenticatedAgentRequest, signal?: AbortSignal) => Promise<AuthenticatedAgentDecision>;
}

export type SocialAgentAuthorizationResult =
  | { authenticated: false; decision: null }
  | {
      authenticated: true;
      session: AuthenticatedSocialAgentSession;
      authorization: AuthenticatedAgentDecision;
    };

const CAPABILITIES: readonly AgentCapability[] = [
  "conversation.respond", "avatar.animate", "world.read", "world.interact",
  "world.navigate", "commerce.quote", "commerce.purchase", "social.message", "social.call",
];

function validIdentifier(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= 256;
}

function validAssertion(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= 8192;
}

/**
 * Validate the complete action envelope before consuming the one-time Social
 * assertion. This prevents malformed internal requests from burning a valid
 * assertion JTI and ensures the audit/authz layer only receives bounded values.
 */
function validateInput(input: SocialAgentAuthorizationInput, now: Date): void {
  const invalid: string[] = [];
  if (!input || typeof input !== "object") invalid.push("input");
  if (!validAssertion(input?.assertion)) invalid.push("assertion");
  if (!validIdentifier(input?.sessionSecret) || (input?.sessionSecret?.length ?? 0) < 32) invalid.push("sessionSecret");
  if (!validIdentifier(input?.grantId)) invalid.push("grantId");
  if (!validIdentifier(input?.agentId)) invalid.push("agentId");
  if (!validIdentifier(input?.worldId)) invalid.push("worldId");
  if (!CAPABILITIES.includes(input?.capability)) invalid.push("capability");
  if (input?.resourceId !== undefined && !validIdentifier(input.resourceId)) invalid.push("resourceId");
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) invalid.push("now");
  if (!input?.replayStore || typeof input.replayStore.consume !== "function") invalid.push("replayStore.consume");
  if (!input?.grantStore || typeof input.grantStore.loadForOwner !== "function") invalid.push("grantStore.loadForOwner");
  if (!input?.consentStore || typeof input.consentStore.loadActiveForRequest !== "function") invalid.push("consentStore.loadActiveForRequest");
  if (typeof input?.auditWriter !== "function") invalid.push("auditWriter");
  if (invalid.length) throw new TypeError("Invalid Social agent authorization request: " + invalid.join(", "));
}

/**
 * End-to-end server-side security composition for one agent action:
 * validate the request envelope, verify and consume the Social assertion,
 * then reload owner-scoped grant and consent and persist the decision.
 * This helper performs no provider call or side effect and must remain server-only.
 */
export async function authorizeSocialAgentAction(
  input: SocialAgentAuthorizationInput,
): Promise<SocialAgentAuthorizationResult> {
  const now = input.now ?? new Date();
  validateInput(input, now);
  input.signal?.throwIfAborted();

  const session = await consumeSocialSessionAssertion(
    input.assertion, input.sessionSecret, input.replayStore, now,
  );
  input.signal?.throwIfAborted();
  if (!session) return { authenticated: false, decision: null };

  const authorizationRequest = {
    authenticatedOwnerUserId: session.ownerUserId,
    grantId: input.grantId,
    agentId: input.agentId,
    capability: input.capability,
    worldId: input.worldId,
    ...(input.resourceId === undefined ? {} : { resourceId: input.resourceId }),
    now: now.getTime(),
  };
  const authorization = input.transactionalAuthorize
    ? await input.transactionalAuthorize(authorizationRequest, input.signal)
    : await authorizeAuthenticatedAgentRequest(
        input.grantStore, input.consentStore, input.auditWriter,
        authorizationRequest, input.signal,
      );
  return { authenticated: true, session, authorization };
}
