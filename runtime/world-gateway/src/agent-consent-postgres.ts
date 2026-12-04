import postgres from "postgres";
import type { AgentCapability } from "./agent-authorization.js";

export interface NewAgentConsent {
  consentId: string;
  ownerUserId: string;
  agentId: string;
  grantId: string;
  worldId: string;
  capabilities: readonly AgentCapability[];
  resourceIds?: readonly string[];
  consentVersion: number;
  grantedAt: number;
  expiresAt: number;
}
export interface AgentConsentRequest {
  authenticatedOwnerUserId: string;
  agentId: string;
  grantId: string;
  worldId: string;
  capability: AgentCapability;
  resourceId?: string;
  now: number;
}
export interface AgentConsent {
  consentId: string; ownerUserId: string; agentId: string; grantId: string;
  worldId: string; capabilities: AgentCapability[]; resourceIds: string[] | null;
  consentVersion: number; grantedAt: number; expiresAt: number; revokedAt: number | null;
}
export interface AgentConsentStore {
  create(input: NewAgentConsent): Promise<AgentConsent>;
  loadActiveForRequest(request: AgentConsentRequest): Promise<AgentConsent | null>;
  revokeForOwner(consentId: string, authenticatedOwnerUserId: string, revokedAt: number): Promise<boolean>;
}
const allowed: readonly AgentCapability[] = [
  "conversation.respond", "avatar.animate", "world.read", "world.interact",
  "world.navigate", "commerce.quote", "commerce.purchase", "social.message", "social.call",
];
const validId = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0 && v.length <= 256;
function validate(input: NewAgentConsent): void {
  if (!input || !validId(input.consentId) || !validId(input.ownerUserId) ||
      !validId(input.agentId) || !validId(input.grantId) || !validId(input.worldId) ||
      !Array.isArray(input.capabilities) || input.capabilities.length === 0 ||
      input.capabilities.some(c => !allowed.includes(c)) ||
      new Set(input.capabilities).size !== input.capabilities.length ||
      (input.resourceIds !== undefined && (!Array.isArray(input.resourceIds) ||
        input.resourceIds.some(id => !validId(id)) || new Set(input.resourceIds).size !== input.resourceIds.length)) ||
      !Number.isInteger(input.consentVersion) || input.consentVersion < 1 ||
      !Number.isFinite(input.grantedAt) || input.grantedAt < 0 ||
      !Number.isFinite(input.expiresAt) || input.expiresAt <= input.grantedAt) {
    throw new TypeError("Invalid agent consent.");
  }
}
type Row = {
  consentId: string; ownerUserId: string; agentId: string; grantId: string; worldId: string;
  capabilities: AgentCapability[]; resourceIds: string[] | null; consentVersion: number;
  grantedAt: Date | string; expiresAt: Date | string; revokedAt: Date | string | null;
};
function map(row: Row): AgentConsent {
  return { ...row, grantedAt: new Date(row.grantedAt).getTime(),
    expiresAt: new Date(row.expiresAt).getTime(),
    revokedAt: row.revokedAt === null ? null : new Date(row.revokedAt).getTime() };
}
export function createPostgresAgentConsentStore(sql: ReturnType<typeof postgres>): AgentConsentStore {
  return {
    async create(input) {
      validate(input);
      const rows = await sql<Row[]>\`
        INSERT INTO virtual_world_agent_consents
          (consent_id, owner_user_id, agent_id, grant_id, world_id, capabilities,
           resource_ids, consent_version, granted_at, expires_at)
        VALUES (${input.consentId}, ${input.ownerUserId}, ${input.agentId}, ${input.grantId},
          ${input.worldId}, ${[...input.capabilities]},
          ${input.resourceIds === undefined ? null : [...input.resourceIds]}, ${input.consentVersion},
          to_timestamp(${input.grantedAt} / 1000.0), to_timestamp(${input.expiresAt} / 1000.0))
        RETURNING consent_id AS "consentId", owner_user_id AS "ownerUserId",
          agent_id AS "agentId", grant_id AS "grantId", world_id AS "worldId",
          capabilities, resource_ids AS "resourceIds", consent_version AS "consentVersion",
          granted_at AS "grantedAt", expires_at AS "expiresAt", revoked_at AS "revokedAt"
      \`;
      if (!rows[0]) throw new Error("agent_consent_insert_returned_no_row");
      return map(rows[0]);
    },
    async loadActiveForRequest(request) {
      if (!request || !validId(request.authenticatedOwnerUserId) || !validId(request.agentId) ||
          !validId(request.grantId) || !validId(request.worldId) ||
          !allowed.includes(request.capability) || !Number.isFinite(request.now)) return null;
      const rows = await sql<Row[]>\`
        SELECT consent_id AS "consentId", owner_user_id AS "ownerUserId",
          agent_id AS "agentId", grant_id AS "grantId", world_id AS "worldId",
          capabilities, resource_ids AS "resourceIds", consent_version AS "consentVersion",
          granted_at AS "grantedAt", expires_at AS "expiresAt", revoked_at AS "revokedAt"
        FROM virtual_world_agent_consents
        WHERE owner_user_id = ${request.authenticatedOwnerUserId}
          AND agent_id = ${request.agentId} AND grant_id = ${request.grantId}
          AND world_id = ${request.worldId} AND ${request.capability} = ANY(capabilities)
          AND granted_at <= to_timestamp(${request.now} / 1000.0)
          AND expires_at > to_timestamp(${request.now} / 1000.0)
          AND revoked_at IS NULL
          AND (resource_ids IS NULL OR (${request.resourceId ?? ""} <> '' AND ${request.resourceId ?? ""} = ANY(resource_ids)))
        ORDER BY granted_at DESC LIMIT 1
      \`;
      return rows[0] ? map(rows[0]) : null;
    },
    async revokeForOwner(consentId, authenticatedOwnerUserId, revokedAt) {
      if (!validId(consentId) || !validId(authenticatedOwnerUserId) ||
          !Number.isFinite(revokedAt) || revokedAt < 0) throw new TypeError("A valid consent, owner and revocation timestamp are required.");
      const rows = await sql\`
        UPDATE virtual_world_agent_consents SET revoked_at = to_timestamp(${revokedAt} / 1000.0)
        WHERE consent_id = ${consentId} AND owner_user_id = ${authenticatedOwnerUserId}
          AND revoked_at IS NULL RETURNING consent_id
      \`;
      return rows.length === 1;
    },
  };
}
