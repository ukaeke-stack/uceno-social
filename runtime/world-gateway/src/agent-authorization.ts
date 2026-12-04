export type AgentCapability =
  | "conversation.respond"
  | "avatar.animate"
  | "world.read"
  | "world.interact"
  | "world.navigate"
  | "commerce.quote"
  | "commerce.purchase"
  | "social.message"
  | "social.call";

export interface AgentAuthorizationGrant {
  grantId: string;
  agentId: string;
  ownerUserId: string;
  worldIds: readonly string[];
  capabilities: readonly AgentCapability[];
  resourceIds?: readonly string[];
  issuedAt: number;
  expiresAt: number;
  revokedAt: number | null;
}

export interface AgentActionRequest {
  agentId: string;
  ownerUserId: string;
  capability: AgentCapability;
  worldId: string;
  resourceId?: string;
}

export type AgentAuthorizationDecision =
  | { allowed: true; code: "authorized" }
  | {
      allowed: false;
      code:
        | "invalid_grant"
        | "grant_revoked"
        | "grant_not_yet_valid"
        | "grant_expired"
        | "agent_mismatch"
        | "owner_mismatch"
        | "capability_not_granted"
        | "world_not_granted"
        | "resource_not_granted"
        | "consent_required";
    };

const CAPABILITIES: readonly AgentCapability[] = [
  "conversation.respond", "avatar.animate", "world.read", "world.interact",
  "world.navigate", "commerce.quote", "commerce.purchase", "social.message", "social.call",
];

function nonEmpty(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= 256;
}

function validStringList(value: unknown): value is readonly string[] {
  return Array.isArray(value) && value.length > 0 &&
    value.every(item => nonEmpty(item)) && new Set(value).size === value.length;
}

/**
 * Evaluates a narrowly scoped grant after the gateway has authenticated the
 * requesting user and loaded the grant from a trusted store. This module does
 * not authenticate tokens, persist grants, or decide whether an agent is safe.
 */
export function authorizeAgentAction(
  grant: AgentAuthorizationGrant,
  request: AgentActionRequest,
  now: number,
): AgentAuthorizationDecision {
  if (
    !grant || !nonEmpty(grant.grantId) || !nonEmpty(grant.agentId) ||
    !nonEmpty(grant.ownerUserId) || !validStringList(grant.worldIds) ||
    !Array.isArray(grant.capabilities) || grant.capabilities.length === 0 ||
    grant.capabilities.some(capability => !CAPABILITIES.includes(capability)) ||
    new Set(grant.capabilities).size !== grant.capabilities.length ||
    (grant.resourceIds !== undefined &&
      (!Array.isArray(grant.resourceIds) ||
       grant.resourceIds.some(id => !nonEmpty(id)) ||
       new Set(grant.resourceIds).size !== grant.resourceIds.length)) ||
    !Number.isFinite(grant.issuedAt) || !Number.isFinite(grant.expiresAt) ||
    grant.issuedAt < 0 || grant.expiresAt <= grant.issuedAt ||
    (grant.revokedAt !== null &&
      (!Number.isFinite(grant.revokedAt) || grant.revokedAt < grant.issuedAt)) ||
    !Number.isFinite(now) || now < 0 ||
    !request || !nonEmpty(request.agentId) || !nonEmpty(request.ownerUserId) ||
    !CAPABILITIES.includes(request.capability) || !nonEmpty(request.worldId) ||
    (request.resourceId !== undefined && !nonEmpty(request.resourceId))
  ) return { allowed: false, code: "invalid_grant" };

  if (grant.revokedAt !== null && grant.revokedAt <= now)
    return { allowed: false, code: "grant_revoked" };
  if (now < grant.issuedAt)
    return { allowed: false, code: "grant_not_yet_valid" };
  if (now >= grant.expiresAt)
    return { allowed: false, code: "grant_expired" };
  if (request.agentId !== grant.agentId)
    return { allowed: false, code: "agent_mismatch" };
  if (request.ownerUserId !== grant.ownerUserId)
    return { allowed: false, code: "owner_mismatch" };
  if (!grant.capabilities.includes(request.capability))
    return { allowed: false, code: "capability_not_granted" };
  if (!grant.worldIds.includes(request.worldId))
    return { allowed: false, code: "world_not_granted" };
  if (grant.resourceIds !== undefined &&
      (!request.resourceId || !grant.resourceIds.includes(request.resourceId)))
    return { allowed: false, code: "resource_not_granted" };

  return { allowed: true, code: "authorized" };
}

export interface AgentAuthorizationAuditEvent {
  eventType: "agent.action.authorization";
  grantId: string;
  agentId: string;
  ownerUserId: string;
  capability: AgentCapability;
  worldId: string;
  resourceId?: string;
  allowed: boolean;
  decisionCode: AgentAuthorizationDecision["code"];
  occurredAt: number;
}

/** Creates a minimal audit record; never include prompts, message bodies or secrets. */
export function createAgentAuthorizationAuditEvent(
  grant: Pick<AgentAuthorizationGrant, "grantId" | "agentId" | "ownerUserId">,
  request: AgentActionRequest,
  decision: AgentAuthorizationDecision,
  occurredAt: number,
): AgentAuthorizationAuditEvent {
  if (
    !nonEmpty(grant.grantId) || !nonEmpty(grant.agentId) || !nonEmpty(grant.ownerUserId) ||
    !request || !CAPABILITIES.includes(request.capability) || !nonEmpty(request.worldId) ||
    !Number.isFinite(occurredAt) || occurredAt < 0
  ) throw new TypeError("A valid identity, action request and timestamp are required for an audit event.");

  return {
    eventType: "agent.action.authorization",
    grantId: grant.grantId,
    agentId: grant.agentId,
    ownerUserId: grant.ownerUserId,
    capability: request.capability,
    worldId: request.worldId,
    ...(request.resourceId ? { resourceId: request.resourceId } : {}),
    allowed: decision.allowed,
    decisionCode: decision.code,
    occurredAt,
  };
}
