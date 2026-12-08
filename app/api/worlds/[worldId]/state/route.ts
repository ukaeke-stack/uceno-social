import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { readWorldClientSession } from "@/lib/world-client-session";
import cityCatalog from "../../../../../runtime/world-gateway/config/world-cities.json";

export const runtime = "nodejs";

type Context = { params: Promise<{ worldId: string }> };
type Vector3 = { x: number; y: number; z: number };
type Quaternion = { x: number; y: number; z: number; w: number };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function vector3(value: unknown): value is Vector3 {
  return isRecord(value) &&
    ["x", "y", "z"].every((key) => typeof value[key] === "number" &&
      Number.isFinite(value[key]) && Math.abs(value[key] as number) <= 100000);
}
function quaternion(value: unknown): value is Quaternion {
  if (!isRecord(value) || !["x", "y", "z", "w"].every((key) =>
    typeof value[key] === "number" && Number.isFinite(value[key]) &&
    Math.abs(value[key] as number) <= 1.01)) return false;
  const length = Math.hypot(value.x as number, value.y as number, value.z as number, value.w as number);
  return length > 0.9 && length < 1.1;
}
function withinCityBounds(city: (typeof cityCatalog.cities)[number], position: Vector3): boolean {
  return position.x >= city.bounds.minX && position.x <= city.bounds.maxX &&
    position.z >= city.bounds.minZ && position.z <= city.bounds.maxZ &&
    position.y >= -100 && position.y <= 5000;
}

async function canAccessWorld(worldId: string, userId: string) {
  const sql = getDb();
  const rows = await sql`
    SELECT w.status, w.visibility, w.owner_user_id AS "ownerUserId",
           COALESCE(m.status, 'none') AS "membershipStatus",
           u.moderation_status AS "moderationStatus",
           u.suspended_until AS "suspendedUntil",
           EXISTS (
             SELECT 1 FROM user_blocks b
             WHERE (b.blocker_id = ${userId}::uuid AND b.blocked_id = w.owner_user_id)
                OR (b.blocker_id = w.owner_user_id AND b.blocked_id = ${userId}::uuid)
           ) AS blocked
    FROM virtual_worlds w
    JOIN users u ON u.id = ${userId}::uuid
    LEFT JOIN virtual_world_memberships m ON m.world_id = w.id AND m.user_id = u.id
    WHERE w.id = ${worldId}::uuid LIMIT 1
  `;
  const world = rows[0];
  if (!world || world.status !== "published" || world.blocked) return false;
  if (world.moderationStatus === "disabled" ||
      (world.moderationStatus === "suspended" &&
       (!world.suspendedUntil || new Date(world.suspendedUntil).getTime() > Date.now()))) return false;
  if (world.membershipStatus === "banned" || world.membershipStatus === "suspended") return false;
  if (world.visibility === "private" &&
      world.membershipStatus !== "active" && world.ownerUserId !== userId) return false;
  return true;
}

// GET /api/worlds/:worldId/state — load the last durable checkpoint, not live movement.
export async function GET(_request: NextRequest, { params }: Context) {
  const { worldId } = await params;
  const session = await readWorldClientSession(_request, worldId);
  if (!session) return NextResponse.json({ error: "Sign in or reconnect to this world" }, { status: 401 });
  if (!/^[0-9a-f-]{36}$/i.test(worldId))
    return NextResponse.json({ error: "Invalid world ID" }, { status: 400 });

  try {
    if (!await canAccessWorld(worldId, session.id))
      return NextResponse.json({ error: "World is unavailable" }, { status: 404 });
    const sql = getDb();
    const rows = await sql`
      SELECT spawn_id AS "spawnId", position, rotation, state, updated_at AS "updatedAt"
      FROM virtual_world_player_state
      WHERE world_id = ${worldId}::uuid AND user_id = ${session.id}::uuid LIMIT 1
    `;
    return NextResponse.json({ checkpoint: rows[0] ?? null }, {
      headers: { "Cache-Control": "no-store, private" }
    });
  } catch (error) {
    console.error("World state load failed", error);
    return NextResponse.json({ error: "World state is unavailable" }, { status: 503 });
  }
}

// PUT /api/worlds/:worldId/state — save a bounded checkpoint on explicit safe points.
export async function PUT(request: NextRequest, { params }: Context) {
  const { worldId } = await params;
  const session = await readWorldClientSession(request, worldId);
  if (!session) return NextResponse.json({ error: "Sign in or reconnect to this world" }, { status: 401 });
  if (!/^[0-9a-f-]{36}$/i.test(worldId))
    return NextResponse.json({ error: "Invalid world ID" }, { status: 400 });

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!isRecord(parsed)) throw new Error("Expected object");
    body = parsed;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const spawnId = body.spawnId;
  const position = body.position;
  const rotation = body.rotation;
  const state = body.state ?? {};
  if ((spawnId !== null && spawnId !== undefined &&
       (typeof spawnId !== "string" || spawnId.length > 80)) ||
      !vector3(position) || !quaternion(rotation) || !isRecord(state) ||
      Buffer.byteLength(JSON.stringify(state), "utf8") > 16000) {
    return NextResponse.json({ error: "Invalid checkpoint fields or state payload too large" }, { status: 400 });
  }

  try {
    if (!await canAccessWorld(worldId, session.id))
      return NextResponse.json({ error: "World is unavailable" }, { status: 404 });
    const sql = getDb();
    const cityRows = await sql`SELECT city_id AS "cityId" FROM virtual_worlds WHERE id = ${worldId}::uuid LIMIT 1`;
    const cityId = String(cityRows[0]?.cityId ?? "");
    const city = cityCatalog.cities.find(item => item.id === cityId);
    if (!city) return NextResponse.json({ error: "World city is not registered" }, { status: 409 });
    if (!withinCityBounds(city, position))
      return NextResponse.json({ error: "Checkpoint position is outside the selected city bounds" }, { status: 400 });
    const px = position.x as number, pz = position.z as number;
    const district = city.districts.find(item =>
      Math.hypot(px - item.center.x, pz - item.center.z) <= item.radius
    );
    const rows = await sql`
      INSERT INTO virtual_world_player_state
        (world_id, user_id, spawn_id, position, rotation, state, updated_at)
      VALUES (
        ${worldId}::uuid, ${session.id}::uuid, ${spawnId ?? null},
        ${JSON.stringify(position)}::jsonb, ${JSON.stringify(rotation)}::jsonb,
        ${JSON.stringify(state)}::jsonb, NOW()
      )
      ON CONFLICT (world_id, user_id) DO UPDATE SET
        spawn_id = EXCLUDED.spawn_id,
        position = EXCLUDED.position,
        rotation = EXCLUDED.rotation,
        state = EXCLUDED.state,
        updated_at = NOW()
      RETURNING updated_at AS "updatedAt"
    `;
    await sql`
      INSERT INTO virtual_world_last_locations
        (user_id, world_id, city_id, district_id, location_kind, target_id,
         position, rotation, activity_progress, saved_at)
      VALUES (${session.id}::uuid, ${worldId}::uuid, ${cityId},
        ${district?.id ?? null}, 'world', NULL,
        ${JSON.stringify(position)}::jsonb, ${JSON.stringify(rotation)}::jsonb,
        ${JSON.stringify((state as Record<string, unknown>).activityProgress ?? {})}::jsonb, NOW())
      ON CONFLICT (user_id) DO UPDATE SET
        world_id = EXCLUDED.world_id, city_id = EXCLUDED.city_id,
        district_id = EXCLUDED.district_id, location_kind = 'world', target_id = NULL,
        position = EXCLUDED.position, rotation = EXCLUDED.rotation,
        activity_progress = EXCLUDED.activity_progress, saved_at = NOW()
    `;
    return NextResponse.json({ saved: true, updatedAt: rows[0]?.updatedAt }, {
      headers: { "Cache-Control": "no-store, private" }
    });
  } catch (error) {
    console.error("World state save failed", error);
    return NextResponse.json({ error: "World checkpoint could not be saved" }, { status: 503 });
  }
}
