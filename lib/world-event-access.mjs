import type { getDb } from "./db";

type Database = ReturnType<typeof getDb>;

// Shared world visibility and safety policy for discovery, event listing,
// event creation and RSVP. Keep this query as the single authorization source.
export async function canAccessWorld(sql: Database, worldId: string, userId: string): Promise<boolean> {
  const rows = await sql`
    SELECT w.status, w.visibility, w.owner_user_id AS "ownerUserId",
           COALESCE(m.status, 'none') AS "membershipStatus",
           EXISTS (
             SELECT 1 FROM user_blocks b
             WHERE (b.blocker_id = ${userId}::uuid AND b.blocked_id = w.owner_user_id)
                OR (b.blocker_id = w.owner_user_id AND b.blocked_id = ${userId}::uuid)
           ) AS blocked
    FROM virtual_worlds w
    LEFT JOIN virtual_world_memberships m
      ON m.world_id = w.id AND m.user_id = ${userId}::uuid
    WHERE w.id = ${worldId}::uuid LIMIT 1
  `;
  const world = rows[0] as {
    status: string;
    visibility: string;
    ownerUserId: string | null;
    membershipStatus: string;
    blocked: boolean;
  } | undefined;

  if (!world || world.status !== "published" || world.blocked ||
      world.membershipStatus === "banned" || world.membershipStatus === "suspended") return false;
  return world.visibility === "public" ||
    world.membershipStatus === "active" || world.ownerUserId === userId;
}
