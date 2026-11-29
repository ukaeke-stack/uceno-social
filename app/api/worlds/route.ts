import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { readSession } from "@/lib/session";

export const runtime = "nodejs";

// GET /api/worlds — list only published worlds the signed-in user may discover.
// Public worlds are discoverable; private/unlisted worlds require active membership
// or ownership. Mutual blocks and suspended/banned memberships fail closed.
export async function GET() {
  const session = await readSession();
  if (!session) return NextResponse.json({ error: "Sign in required" }, { status: 401 });

  try {
    const sql = getDb();
    const worlds = await sql`
      SELECT w.id, w.slug, w.name, w.description, w.visibility,
             w.region, w.max_players AS "maxPlayers",
             COALESCE(m.role, CASE WHEN w.owner_user_id = ${session.id}::uuid THEN 'owner' ELSE 'member' END) AS "membershipRole",
             CASE WHEN w.owner_user_id = ${session.id}::uuid THEN true ELSE false END AS "isOwner"
      FROM virtual_worlds w
      LEFT JOIN virtual_world_memberships m
        ON m.world_id = w.id AND m.user_id = ${session.id}::uuid
      WHERE w.status = 'published'
        AND COALESCE(m.status, 'none') NOT IN ('banned', 'suspended')
        AND NOT EXISTS (
          SELECT 1 FROM user_blocks b
          WHERE (b.blocker_id = ${session.id}::uuid AND b.blocked_id = w.owner_user_id)
             OR (b.blocker_id = w.owner_user_id AND b.blocked_id = ${session.id}::uuid)
        )
        AND (
          w.visibility = 'public'
          OR w.owner_user_id = ${session.id}::uuid
          OR (w.visibility IN ('private', 'unlisted') AND m.status = 'active')
        )
      ORDER BY CASE WHEN w.owner_user_id = ${session.id}::uuid THEN 0 ELSE 1 END,
               w.name ASC
      LIMIT 100
    `;
    return NextResponse.json({ worlds }, {
      headers: { "Cache-Control": "no-store, private" }
    });
  } catch (error) {
    console.error("World discovery failed", error);
    return NextResponse.json({ error: "Worlds are unavailable" }, { status: 503 });
  }
}
