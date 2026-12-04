import postgres from "postgres";
import type { AgentAuthorizationGrant, AgentCapability } from "./agent-authorization.js";

export interface NewAgentPermissionGrant {
  grantId: string;
  agentId: string;
  /** Must be sourced from the authenticated server session, not client input. */
  ownerUserId: string;
  worldIds: readonly string[];
  capabilities: readonly AgentCapability[];
  resourceIds?: readonly string[];
  issuedAt: number;
  expiresAt: number;
}

export interface AgentPermissionGrantStore {
  create(input: NewAgentPermissionGrant): Promise<AgentAuthorizationGrant>;
  loadForOwner(grantId: string, authenticatedOwnerUserId: string): Promise<AgentAuthorizationGrant | null>;
  revokeForOwner(grantId: string, authenticatedOwnerUserId: string, revokedAt: number): Promise<boolean>;
}

const ALLOWED_CAPABILITIES: readonly AgentCapability[] = [
  "conversation.respond", "avatar.animate", "world.read", "world.interact",
  "world.navigate", "commerce.quote", "commerce.purchase", "social.message", "social.call",
];

function nonEmpty(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0 && value.length <= 256;
}
function validUniqueList(value: readonly string[]): boolean {
  return Array.isArray(value) && value.length > 0 &&
    value.every(nonEmpty) && new Set(value).size === value.length;
}
function validate(input: NewAgentPermissionGrant): void {
  if (!input || !nonEmpty(input.grantId) || !nonEmpty(input.agentId) ||
      !nonEmpty(input.ownerUserId) || !validUniqueList(input.worldIds) ||
      !Array.isArray(input.capabilities) || input.capabilities.length === 0 ||
      input.capabilities.some(value => !ALLOWED_CAPABILITIES.includes(value)) ||
      new Set(input.capabilities).size !== input.capabilities.length ||
      (input.resourceIds !== undefined &&
        (!Array.isArray(input.resourceIds) ||
         input.resourceIds.some(value => !nonEmpty(value)) ||
         new Set(input.resourceIds).size !== input.resourceIds.length)) ||
      !Number.isFinite(input.issuedAt) || input.issuedAt < 0 ||
      !Number.isFinite(input.expiresAt) || input.expiresAt <= input.issuedAt) {
    throw new TypeError("Invalid agent permission grant.");
  }
}

type GrantRow = {
  grantId: string; agentId: string; ownerUserId: string;
  worldIds: string[]; capabilities: AgentCapability[]; resourceIds: string[] | null;
  issuedAt: Date | string; expiresAt: Date | string; revokedAt: Date | string | null;
};
function toGrant(row: GrantRow): AgentAuthorizationGrant {
  return {
    grantId: row.grantId,
    agentId: row.agentId,
    ownerUserId: row.ownerUserId,
    worldIds: row.worldIds,
    capabilities: row.capabilities,
    ...(row.resourceIds === null ? {} : { resourceIds: row.resourceIds }),
    issuedAt: new Date(row.issuedAt).getTime(),
    expiresAt: new Date(row.expiresAt).getTime(),
    revokedAt: row.revokedAt === null ? null : new Date(row.revokedAt).getTime(),
  };
}

/**
 * Database adapter only. Callers must authenticate the owner and supply that
 * immutable server-derived ID. Never expose these methods directly to clients.
 */
export function createPostgresAgentPermissionGrantStore(
  sql: ReturnType<typeof postgres>,
): AgentPermissionGrantStore {
  return {
    async create(input) {
      validate(input);
      const rows = await sql<GrantRow[]>`
        INSERT INTO virtual_world_agent_permission_grants (
          grant_id, agent_id, owner_user_id, world_ids, capabilities, resource_ids,
          issued_at, expires_at
        ) VALUES (
          ${input.grantId}, ${input.agentId}, ${input.ownerUserId},
          ${[...input.worldIds]}, ${[...input.capabilities]},
          ${input.resourceIds === undefined ? null : [...input.resourceIds]},
          to_timestamp(${input.issuedAt} / 1000.0),
          to_timestamp(${input.expiresAt} / 1000.0)
        )
        RETURNING grant_id AS "grantId", agent_id AS "agentId",
          owner_user_id AS "ownerUserId", world_ids AS "worldIds",
          capabilities AS "capabilities", resource_ids AS "resourceIds",
          issued_at AS "issuedAt", expires_at AS "expiresAt", revoked_at AS "revokedAt"
      `;
      if (!rows[0]) throw new Error("agent_grant_insert_returned_no_row");
      return toGrant(rows[0]);
    },
    async loadForOwner(grantId, authenticatedOwnerUserId) {
      if (!nonEmpty(grantId) || !nonEmpty(authenticatedOwnerUserId)) return null;
      const rows = await sql<GrantRow[]>`
        SELECT grant_id AS "grantId", agent_id AS "agentId",
          owner_user_id AS "ownerUserId", world_ids AS "worldIds",
          capabilities AS "capabilities", resource_ids AS "resourceIds",
          issued_at AS "issuedAt", expires_at AS "expiresAt", revoked_at AS "revokedAt"
        FROM virtual_world_agent_permission_grants
        WHERE grant_id = ${grantId} AND owner_user_id = ${authenticatedOwnerUserId}
        LIMIT 1
      `;
      return rows[0] ? toGrant(rows[0]) : null;
    },
    async revokeForOwner(grantId, authenticatedOwnerUserId, revokedAt) {
      if (!nonEmpty(grantId) || !nonEmpty(authenticatedOwnerUserId) ||
          !Number.isFinite(revokedAt) || revokedAt < 0) {
        throw new TypeError("A valid grant, authenticated owner and revocation timestamp are required.");
      }
      const rows = await sql`
        UPDATE virtual_world_agent_permission_grants
        SET revoked_at = to_timestamp(${revokedAt} / 1000.0)
        WHERE grant_id = ${grantId} AND owner_user_id = ${authenticatedOwnerUserId}
          AND revoked_at IS NULL
        RETURNING grant_id
      `;
      return rows.length === 1;
    },
  };
}
