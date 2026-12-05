import postgres from "postgres";

export interface AgentSessionAssertionReplayStore {
  consume(assertionId: string, ownerUserId: string, expiresAt: number, now: number): Promise<boolean>;
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** Atomic one-time assertion consumption. Use a least-privilege gateway DB role. */
export function createPostgresAgentSessionAssertionReplayStore(
  sql: ReturnType<typeof postgres>,
): AgentSessionAssertionReplayStore {
  return {
    async consume(assertionId, ownerUserId, expiresAt, now) {
      if (!UUID.test(assertionId) || !UUID.test(ownerUserId) ||
          !Number.isFinite(expiresAt) || !Number.isFinite(now) || expiresAt <= now) return false;
      const rows = await sql<{ assertionId: string }[]>`
        INSERT INTO virtual_world_agent_session_assertion_replays
          (assertion_id, owner_user_id, expires_at, consumed_at)
        VALUES (${assertionId}::uuid, ${ownerUserId}::uuid,
          to_timestamp(${expiresAt} / 1000.0), to_timestamp(${now} / 1000.0))
        ON CONFLICT (assertion_id) DO NOTHING
        RETURNING assertion_id AS "assertionId"
      `;
      return rows.length === 1;
    },
  };
}
