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
  if (!input || !validAssertion(input.assertion) ||
      !validIdentifier(input.sessionSecret) || input.sessionSecret.length < 32 ||
      !validIdentifier(input.grantId) || !validIdentifier(input.agentId) ||
      !validIdentifier(input.worldId) || !CAPABILITIES.includes(input.capability) ||
      (input.resourceId !== undefined && !validIdentifier(input.resourceId)) ||
      !(now instanceof Date) || !Number.isFinite(now.getTime()) ||
      !input.replayStore || typeof input.replayStore.consume !== "function" ||
      !input.grantStore || typeof input.grantStore.loadForOwner !== "function" ||
      !input.consentStore || typeof input.consentStore.loadActiveForRequest !== "function" ||
      typeof input.auditWriter !== "function") {
    throw new TypeError("Invalid Social agent authorization request.");
  }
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

  const session = await consumeSocialSessionAssertion(
    input.assertion, input.sessionSecret, input.replayStore, now,
  );
  if (!session) return { authenticated: false, decision: null };

  const authorization = await authorizeAuthenticatedAgentRequest(
    input.grantStore,
    input.consentStore,
    input.auditWriter,
    {
      authenticatedOwnerUserId: session.ownerUserId,
      grantId: input.grantId,
      agentId: input.agentId,
      capability: input.capability,
      worldId: input.worldId,
      ...(input.resourceId === undefined ? {} : { resourceId: input.resourceId }),
      now: now.getTime(),
    },
  );
  return { authenticated: true, session, authorization };
}
