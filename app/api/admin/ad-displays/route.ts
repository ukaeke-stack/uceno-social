import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { readSession } from "@/lib/session";

export const runtime = "nodejs";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CITIES = ["meridian","solstice","verdant","nexus","aurora","saffron","monsoon","eclipse","origin","atlas"];
const KINDS = ["billboard","glass_facade","mall_screen","transit_screen","stadium_screen"];
const TIERS = ["standard","premium","landmark"];

async function admin() {
  const session = await readSession();
  if (!session) return { response: NextResponse.json({ error: "Sign in required" }, { status: 401 }) };
  const ids = (process.env.ADMIN_USER_IDS ?? "").split(",").map(value => value.trim().toLowerCase());
  if (!ids.includes(session.id.toLowerCase()))
    return { response: NextResponse.json({ error: "Platform administrator access required" }, { status: 403 }) };
  return { session };
}

export async function GET(request: NextRequest) {
  const auth = await admin();
  if (auth.response) return auth.response;
  const city = request.nextUrl.searchParams.get("city");
  if (city && !CITIES.includes(city)) return NextResponse.json({ error: "Invalid city" }, { status: 400 });
  try {
    const sql = getDb();
    const displays = await sql`
      SELECT id, world_id AS "worldId", city_id AS "cityId",
        display_key AS "displayKey", display_name AS "displayName",
        display_kind AS "displayKind", placement_tier AS "placementTier",
        location_key AS "locationKey", district_id AS "districtId",
        width_px AS "widthPx", height_px AS "heightPx",
        max_video_seconds AS "maxVideoSeconds", enabled,
        placement_verified_at AS "placementVerifiedAt",
        placement_verified_by AS "placementVerifiedBy"
      FROM virtual_ad_displays
      WHERE (${city}::text IS NULL OR city_id = ${city})
      ORDER BY city_id, placement_tier DESC, display_name
      LIMIT 500
    `;
    return NextResponse.json({ displays }, { headers: { "Cache-Control": "no-store, private" } });
  } catch (error) {
    console.error("Display inventory list failed", error);
    return NextResponse.json({ error: "Display inventory unavailable. Apply migration 044." }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await admin();
  if (auth.response) return auth.response;
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Expected object");
    body = parsed as Record<string, unknown>;
  } catch { return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 }); }

  const worldId = body.worldId;
  const cityId = body.cityId;
  const displayKey = body.displayKey;
  const displayName = body.displayName;
  const displayKind = body.displayKind;
  const placementTier = body.placementTier ?? "standard";
  const locationKey = body.locationKey;
  const districtId = body.districtId ?? null;
  const widthPx = body.widthPx ?? 1920;
  const heightPx = body.heightPx ?? 1080;
  const maxVideoSeconds = body.maxVideoSeconds ?? 180;
  if (typeof worldId !== "string" || !UUID.test(worldId) ||
      typeof cityId !== "string" || !CITIES.includes(cityId) ||
      typeof displayKey !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,119}$/.test(displayKey) ||
      typeof displayName !== "string" || displayName.trim().length < 3 || displayName.trim().length > 140 ||
      typeof displayKind !== "string" || !KINDS.includes(displayKind) ||
      typeof placementTier !== "string" || !TIERS.includes(placementTier) ||
      typeof locationKey !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,179}$/.test(locationKey) ||
      (districtId !== null && (typeof districtId !== "string" || districtId.length > 100)) ||
      !Number.isInteger(widthPx) || Number(widthPx) < 256 || Number(widthPx) > 16384 ||
      !Number.isInteger(heightPx) || Number(heightPx) < 256 || Number(heightPx) > 16384 ||
      !Number.isInteger(maxVideoSeconds) || Number(maxVideoSeconds) < 1 || Number(maxVideoSeconds) > 180) {
    return NextResponse.json({ error: "Invalid display inventory fields" }, { status: 400 });
  }

  try {
    const sql = getDb();
    const worlds = await sql`SELECT city_id AS "cityId", status FROM virtual_worlds WHERE id = ${worldId}::uuid LIMIT 1`;
    if (!worlds.length || worlds[0].cityId !== cityId || worlds[0].status !== "published")
      return NextResponse.json({ error: "Display must reference a published world in the same city" }, { status: 409 });
    const rows = await sql`
      INSERT INTO virtual_ad_displays
        (world_id, city_id, display_key, display_name, display_kind, placement_tier,
         location_key, district_id, width_px, height_px, max_video_seconds, enabled)
      VALUES (${worldId}::uuid, ${cityId}, ${displayKey}, ${displayName.trim()},
        ${displayKind}, ${placementTier}, ${locationKey}, ${districtId},
        ${Number(widthPx)}, ${Number(heightPx)}, ${Number(maxVideoSeconds)}, FALSE)
      RETURNING id, display_key AS "displayKey", city_id AS "cityId",
        display_name AS "displayName", enabled
    `;
    return NextResponse.json({ display: rows[0], note: "Registered disabled. A reviewer must verify the actual imported Unity scene object and location key before enabling this advertising surface." }, { status: 201 });
  } catch (error) {
    console.error("Display registration failed", error);
    return NextResponse.json({ error: "Display could not be registered. Apply migration 044." }, { status: 503 });
  }
}
