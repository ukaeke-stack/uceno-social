import {
  authorizeAgentAction,
  createAgentAuthorizationAuditEvent,
  type AgentActionRequest,
  type AgentAuthorizationAuditEvent,
  type AgentAuthorizationDecision,
  type AgentCapability,
} from "./agent-authorization.js";
import type { AgentPermissionGrantStore } from "./agent-grants-postgres.js";
import type { AgentConsentStore } from "./agent-consent-postgres.js";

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
  | { allowed: false; decision: Extract<AgentAuthorizationDecision, { allowed: false }>; auditEvent?: AgentAuthorizationAuditEvent };

/**
 * Mandatory grant + explicit-consent boundary. Both records are reloaded on
 * every request. Call before private-data access, provider invocation or side effects.
 * Owner identity must come from the verified server session, never request JSON.
 */
export async function authorizeAuthenticatedAgentRequest(
  store: AgentPermissionGrantStore,
  consentStore: AgentConsentStore,
  auditWriter: (event: AgentAuthorizationAuditEvent) => Promise<void>,
  request: AuthenticatedAgentRequest,
  signal?: AbortSignal,
): Promise<AuthenticatedAgentDecision> {
  if (!request || typeof request.authenticatedOwnerUserId !== "string" ||
      request.authenticatedOwnerUserId.trim().length === 0) {
    throw new TypeError("A verified authenticated owner identity is required.");
  }
  signal?.throwIfAborted();
  const grant = await store.loadForOwner(request.grantId, request.authenticatedOwnerUserId);
  signal?.throwIfAborted();
  if (!grant) {
    const decision = { allowed: false as const, code: "invalid_grant" as const };
    // Record the attempted grant identifier, not a fabricated grant row.
    // The owner identity is trusted session data; the other identifiers are
    // bounded request attributes and are validated by the audit-event factory.
    const attemptedIdentity = {
      grantId: request.grantId,
      agentId: request.agentId,
      ownerUserId: request.authenticatedOwnerUserId,
    };
    const attemptedAction: AgentActionRequest = {
      agentId: request.agentId,
      ownerUserId: request.authenticatedOwnerUserId,
      capability: request.capability,
      worldId: request.worldId,
      ...(request.resourceId === undefined ? {} : { resourceId: request.resourceId }),
    };
    const auditEvent = createAgentAuthorizationAuditEvent(
      attemptedIdentity, attemptedAction, decision, request.now,
    );
    await auditWriter(auditEvent);
    return { allowed: false, decision, auditEvent };
  }

  const action: AgentActionRequest = {
    agentId: request.agentId,
    ownerUserId: request.authenticatedOwnerUserId,
    capability: request.capability,
    worldId: request.worldId,
    ...(request.resourceId === undefined ? {} : { resourceId: request.resourceId }),
  };
  let decision = authorizeAgentAction(grant, action, request.now);
  if (decision.allowed) {
    const consent = await consentStore.loadActiveForRequest({
      authenticatedOwnerUserId: request.authenticatedOwnerUserId,
      agentId: request.agentId,
      grantId: request.grantId,
      worldId: request.worldId,
      capability: request.capability,
      ...(request.resourceId === undefined ? {} : { resourceId: request.resourceId }),
      now: request.now,
    });
    signal?.throwIfAborted();
    if (!consent) decision = { allowed: false, code: "consent_required" };
  }
  signal?.throwIfAborted();
  const auditEvent = createAgentAuthorizationAuditEvent(grant, action, decision, request.now);
  // Fail closed: if durable authorization audit fails, caller must not execute.
  await auditWriter(auditEvent);
  return decision.allowed
    ? { allowed: true, decision, auditEvent }
    : { allowed: false, decision, auditEvent };
}
