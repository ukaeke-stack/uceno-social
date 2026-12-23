import { jwtVerify } from "jose";
import { NextRequest } from "next/server";
import { getDb } from "@/lib/db";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function worldTokenKey() {
  const secret = process.env.WORLD_TOKEN_SECRET;
  if (!secret || secret.length < 32) throw new Error("WORLD_TOKEN_SECRET must be at least 32 characters");
  return new TextEncoder().encode(secret);
}

export type WorldApiSession = {
  id: string;
  worldId: string;
  instanceId: string;
};

/**
 * Authenticate native Unity requests with the short-lived, world-scoped
 * bearer token issued by /api/worlds/entry. The browser-only uceno_session
 * cookie is intentionally not required by the Unity client.
 */
export async function readWorldApiSession(request: NextRequest): Promise<WorldApiSession | null> {
  const authorization = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(authorization);
  if (!match) return null;

  try {
    const { payload } = await jwtVerify(match[1], worldTokenKey(), {
      algorithms: ["HS256"],
      issuer: "uceno-social",
      audience: "uceno-world-gateway"
    });
    const userId = payload.sub;
    const worldId = payload.world_id;
    const instanceId = payload.instance_id;
    if (typeof userId !== "string" || !UUID.test(userId) ||
        typeof worldId !== "string" || !UUID.test(worldId) ||
        typeof instanceId !== "string" || !UUID.test(instanceId) ||
        !["unity-android", "unity-desktop"].includes(String(payload.client_type))) return null;

    const sql = getDb();
    const rows = await sql`
      SELECT w.id, w.status, w.visibility, w.owner_user_id AS "ownerUserId",
        u.moderation_status AS "moderationStatus", u.suspended_until AS "suspendedUntil",
        COALESCE(m.status, 'none') AS "membershipStatus",
        EXISTS (
          SELECT 1 FROM user_blocks b
          WHERE (b.blocker_id = ${userId}::uuid AND b.blocked_id = w.owner_user_id)
             OR (b.blocker_id = w.owner_user_id AND b.blocked_id = ${userId}::uuid)
        ) AS blocked
      FROM virtual_worlds w
      JOIN users u ON u.id = ${userId}::uuid
      LEFT JOIN virtual_world_memberships m
        ON m.world_id = w.id AND m.user_id = ${userId}::uuid
      WHERE w.id = ${worldId}::uuid
      LIMIT 1
    `;
    const world = rows[0];
    if (!world || world.status !== "published" || world.blocked ||
        world.moderationStatus === "disabled" ||
        (world.moderationStatus === "suspended" &&
          (!world.suspendedUntil || new Date(world.suspendedUntil).getTime() > Date.now())) ||
        world.membershipStatus === "banned" || world.membershipStatus === "suspended" ||
        (world.visibility === "private" &&
          world.membershipStatus !== "active" && world.ownerUserId !== userId)) return null;

    return { id: userId, worldId, instanceId };
  } catch {
    return null;
  }
}
