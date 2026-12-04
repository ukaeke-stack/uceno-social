import {
  authorizeAgentAction,
  createAgentAuthorizationAuditEvent,
  type AgentActionRequest,
  type AgentAuthorizationAuditEvent,
  type AgentAuthorizationDecision,
  type AgentCapability,
} from "./agent-authorization.js";
import type { AgentPermissionGrantStore } from "./agent-grants-postgres.js";

export interface AuthenticatedAgentRequest {
  /** Derived from a verified gateway session; never read from request JSON. */
  authenticatedOwnerUserId: string;
  grantId: string;
  agentId: string;
  capability: AgentCapability;
  worldId: string;
  resourceId?: string;
  now: number;
}

export type AuthenticatedAgentDecision =
  | { allowed: true; decision: Extract<AgentAuthorizationDecision, { allowed: true }>; auditEvent: AgentAuthorizationAuditEvent }
  | { allowed: false; decision: AgentAuthorizationDecision; auditEvent?: AgentAuthorizationAuditEvent };

/**
 * Authenticated request boundary for agent capabilities.
 * Reloads the grant on every action, so expiry/revocation is not hidden by a
 * process cache. Owner identity is supplied only by verified server context.
 * Call this before reading user data or invoking any agent side effect.
 */
export async function authorizeAuthenticatedAgentRequest(
  store: AgentPermissionGrantStore,
  auditWriter: (event: AgentAuthorizationAuditEvent) => Promise<void>,
  request: AuthenticatedAgentRequest,
): Promise<AuthenticatedAgentDecision> {
  if (!request || typeof request.authenticatedOwnerUserId !== "string" ||
      request.authenticatedOwnerUserId.trim().length === 0) {
    throw new TypeError("A verified authenticated owner identity is required.");
  }
  const grant = await store.loadForOwner(request.grantId, request.authenticatedOwnerUserId);
  if (!grant) {
    return { allowed: false, decision: { allowed: false, code: "invalid_grant" } };
  }

  const action: AgentActionRequest = {
    agentId: request.agentId,
    ownerUserId: request.authenticatedOwnerUserId,
    capability: request.capability,
    worldId: request.worldId,
    ...(request.resourceId === undefined ? {} : { resourceId: request.resourceId }),
  };
  const decision = authorizeAgentAction(grant, action, request.now);
  const auditEvent = createAgentAuthorizationAuditEvent(grant, action, decision, request.now);
  // Fail closed. An audit outage must prevent the caller from executing the action.
  await auditWriter(auditEvent);
  return decision.allowed
    ? { allowed: true, decision, auditEvent }
    : { allowed: false, decision, auditEvent };
}
