import postgres from "postgres";
import type { AgentAuthorizationAuditEvent } from "./agent-authorization.js";

/**
 * PostgreSQL-backed append operation for minimal authorization audit events.
 * The caller must provide a least-privilege database role and must not expose
 * this writer to untrusted clients. No prompt or conversation content is stored.
 */
export function createPostgresAgentAuditWriter(
  sql: ReturnType<typeof postgres>,
): (event: AgentAuthorizationAuditEvent) => Promise<void> {
  return async event => {
    await sql`
      INSERT INTO virtual_world_agent_authorization_audit (
        event_type, grant_id, agent_id, owner_user_id, capability, world_id,
        resource_id, allowed, decision_code, occurred_at
      ) VALUES (
        ${event.eventType}, ${event.grantId}, ${event.agentId}, ${event.ownerUserId},
        ${event.capability}, ${event.worldId}, ${event.resourceId ?? null},
        ${event.allowed}, ${event.decisionCode}, to_timestamp(${event.occurredAt} / 1000.0)
      )
    `;
  };
}
