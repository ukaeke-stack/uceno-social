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

/**
 * End-to-end server-side security composition for one agent action:
 * verify and consume the Social assertion first, then reload owner-scoped
 * grant and consent and persist the authorization decision. This helper
 * performs no provider call or side effect and must remain server-only.
 */
export async function authorizeSocialAgentAction(
  input: SocialAgentAuthorizationInput,
): Promise<SocialAgentAuthorizationResult> {
  const now = input.now ?? new Date();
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
