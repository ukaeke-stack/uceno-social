import { NextRequest, NextResponse } from "next/server";
import { SignJWT, jwtVerify } from "jose";
import { randomUUID } from "node:crypto";
import { notifyEmergencyBroadcast } from "@/lib/notifications";
import { getDb } from "@/lib/db";
import { readSession } from "@/lib/session";

export const runtime = "nodejs";
const CITIES = ["meridian","solstice","verdant","nexus","aurora","saffron","monsoon","eclipse","origin","atlas"] as const;
type City = typeof CITIES[number];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function adminIds() {
  return (process.env.ADMIN_USER_IDS ?? "").split(",").map(x => x.trim()).filter(x => UUID.test(x));
}
function liveKitConfig() {
  const url = process.env.LIVEKIT_URL;
  const key = process.env.LIVEKIT_API_KEY;
  const secret = process.env.LIVEKIT_API_SECRET;
  if (!url || !key || !secret || secret.length < 32) return null;
  return { url, key, secret };
}
async function liveKitToken(identity: string, room: string, canPublish: boolean) {
  const cfg = liveKitConfig();
  if (!cfg) throw new Error("LiveKit broadcast credentials are not configured");
  return new SignJWT({
    name: canPublish ? "UCENO Emergency Broadcaster" : "UCENO Emergency Viewer",
    video: { roomJoin: true, room, canPublish, canSubscribe: true, canPublishData: canPublish }
  }).setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer(cfg.key).setSubject(identity).setIssuedAt()
    .setNotBefore("0s").setExpirationTime("2h")
    .sign(new TextEncoder().encode(cfg.secret));
}
async function resolveViewer(request: NextRequest) {
  const session = await readSession();
  let userId = session?.id ?? null;
  let worldId: string | null = null;
  if (!userId) {
    const header = request.headers.get("authorization") ?? "";
    const match = /^Bearer ([A-Za-z0-9._-]+)$/.exec(header);
    const secret = process.env.WORLD_TOKEN_SECRET;
    if (!match || !secret || secret.length < 32) return null;
    try {
      const verified = await jwtVerify(match[1], new TextEncoder().encode(secret), {
        algorithms: ["HS256"], issuer: "uceno-social", audience: "uceno-world-gateway"
      });
      if (typeof verified.payload.sub !== "string" || typeof verified.payload.world_id !== "string" ||
          !UUID.test(verified.payload.sub) || !UUID.test(verified.payload.world_id)) return null;
      userId = verified.payload.sub;
      worldId = verified.payload.world_id;
    } catch { return null; }
  }
  const sql = getDb();
  const presence = await sql`
    SELECT w.city_id AS "cityId"
    FROM virtual_world_presence p
    JOIN virtual_worlds w ON w.id = p.world_id
    WHERE p.user_id = ${userId}::uuid
      AND (${worldId}::uuid IS NULL OR p.world_id = ${worldId}::uuid)
      AND p.last_seen >= NOW() - INTERVAL '2 minutes'
    ORDER BY p.last_seen DESC LIMIT 1
  `;
  if (!presence.length || !CITIES.includes(presence[0].cityId as City)) return null;
  return { userId, cityId: presence[0].cityId as City };
}

async function authorizedAdmin() {
  const session = await readSession();
  if (!session) return { response: NextResponse.json({ error: "Sign in required" }, { status: 401 }) };
  if (!adminIds().some(id => id.toLowerCase() === session.id.toLowerCase()))
    return { response: NextResponse.json({ error: "Emergency broadcast administrator access required" }, { status: 403 }) };
  return { session };
}

export async function GET(request: NextRequest) {
  const viewer = await resolveViewer(request);
  if (!viewer) return NextResponse.json({ error: "An authenticated active virtual-world presence is required" }, { status: 401 });
  try {
    const sql = getDb();
    const rows = await sql`
      SELECT b.id, b.title, b.message, b.target_scope AS "targetScope",
        b.stream_provider AS "streamProvider", b.stream_room AS "streamRoom",
        b.starts_at AS "startsAt"
      FROM virtual_emergency_broadcasts b
      JOIN virtual_emergency_broadcast_targets t ON t.broadcast_id = b.id
      WHERE b.status = 'live' AND t.city_id = ${viewer.cityId}
      ORDER BY b.starts_at DESC LIMIT 5
    `;
    const broadcasts = await Promise.all(rows.map(async row => ({
      ...row,
      viewerToken: await liveKitToken(viewer.userId + "-" + randomUUID(), row.streamRoom, false),
      liveKitUrl: liveKitConfig()?.url ?? null
    })));
    return NextResponse.json({ cityId: viewer.cityId, broadcasts }, { headers: { "Cache-Control": "no-store, private" } });
  } catch (error) {
    console.error("Emergency broadcast feed failed", error);
    return NextResponse.json({ error: "Emergency broadcast feed unavailable" }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await authorizedAdmin();
  if (auth.response) return auth.response;
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Expected object");
    body = parsed as Record<string, unknown>;
  } catch { return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 }); }
  const scope = body.targetScope;
  const title = typeof body.title === "string" ? body.title.trim() : "";
  const message = typeof body.message === "string" ? body.message.trim() : "";
  const cityIds = Array.isArray(body.cityIds) ? body.cityIds : [];
  if (!["one_city","selected_cities","all_cities"].includes(String(scope)) ||
      title.length < 3 || title.length > 160 || message.length > 4000 ||
      cityIds.some(city => typeof city !== "string" || !CITIES.includes(city as City)) ||
      (scope === "one_city" && cityIds.length !== 1) ||
      (scope === "selected_cities" && (cityIds.length < 1 || cityIds.length > CITIES.length)) ||
      (scope === "all_cities" && cityIds.length !== 0)) {
    return NextResponse.json({ error: "Invalid broadcast title, message or city targeting" }, { status: 400 });
  }
  const cfg = liveKitConfig();
  if (!cfg) return NextResponse.json({ error: "LiveKit is not configured; no emergency broadcast was created" }, { status: 503 });
  const targets: City[] = scope === "all_cities" ? [...CITIES] : [...new Set(cityIds as City[])];
  const room = "uceno-emergency-" + crypto.randomUUID();
  try {
    const sql = getDb();
    const createdRows = await sql`
      WITH created AS (
        INSERT INTO virtual_emergency_broadcasts
          (created_by, title, message, target_scope, status, stream_provider, stream_room, starts_at)
        VALUES (${auth.session.id}::uuid, ${title}, ${message}, ${scope},
          'live', 'livekit', ${room}, NOW())
        RETURNING id, title, message, target_scope AS "targetScope",
          stream_room AS "streamRoom", starts_at AS "startsAt"
      ), targets_inserted AS (
        INSERT INTO virtual_emergency_broadcast_targets(broadcast_id, city_id, district_id)
        SELECT created.id, target_city.city_id, '*'
        FROM created CROSS JOIN unnest(${targets}::text[]) AS target_city(city_id)
        RETURNING broadcast_id
      ), audit_inserted AS (
        INSERT INTO virtual_emergency_broadcast_audit(broadcast_id, actor_user_id, action, detail)
        SELECT created.id, ${auth.session.id}::uuid, 'started',
          ${JSON.stringify({ scope, cities: targets })}::jsonb
        FROM created
        RETURNING id
      )
      SELECT id, title, message, "targetScope", "streamRoom", "startsAt" FROM created
    `;
    const created = createdRows[0];
    if (!created) throw new Error("Emergency broadcast insert returned no row");
    const publisherToken = await liveKitToken(auth.session.id, room, true);
    void notifyEmergencyBroadcast({ broadcastId: created.id, title, message, cityIds: targets })
      .catch(error => console.error("Emergency push fan-out failed; clients can still poll the live feed", error));
    return NextResponse.json({
      broadcast: { ...created, cities: targets },
      liveKit: { url: cfg.url, room, publisherToken },
      notice: "Broadcast is live. Client must publish the administrator's camera/microphone to this room and render the emergency overlay for targeted city users."
    }, { status: 201, headers: { "Cache-Control": "no-store, private" } });
  } catch (error) {
    console.error("Emergency broadcast start failed", error);
    return NextResponse.json({ error: "Emergency broadcast could not start" }, { status: 503 });
  }
}
