import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { readWorldApiSession } from "@/lib/world-api-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const CITY = /^(meridian|solstice|verdant|nexus|aurora|saffron|monsoon|eclipse|origin|atlas)$/;

type Context = { params: Promise<{ displayKey: string }> };

// The client receives only currently eligible bookings. Frequency caps are
// checked against server-recorded play_started events, never client counters.
export async function GET(request: NextRequest, context: Context) {
  const session = await readWorldApiSession(request);
  if (!session) return NextResponse.json({ error: "A valid in-world session is required" }, { status: 401 });

  const { displayKey } = await context.params;
  const worldId = request.nextUrl.searchParams.get("worldId");
  const city = request.nextUrl.searchParams.get("city");
  if (!displayKey || displayKey.length > 120 || !worldId || !UUID.test(worldId) ||
      !city || !CITY.test(city)) {
    return NextResponse.json({ error: "Invalid display, world, or city" }, { status: 400 });
  }
  if (worldId !== session.worldId) {
    return NextResponse.json({ error: "The requested world does not match the authenticated world session" }, { status: 403 });
  }

  try {
    const sql = getDb();
    const rows = await sql`
      SELECT p.booking_id AS "bookingId",
        p.asset_key AS "assetKey",
        p.media_type AS "mediaType",
        p.slot_duration_seconds AS "slotDurationSeconds",
        p.has_audio AS "hasAudio",
        p.frequency_weight AS "frequencyWeight",
        p.max_plays_per_hour AS "maxPlaysPerHour",
        p.exclusive_takeover AS "exclusiveTakeover",
        p.campaign_id AS "campaignId",
        p.creative_id AS "creativeId",
        p.display_id AS "displayId",
        COALESCE(plays.count, 0)::integer AS "playsLastHour"
      FROM virtual_ad_servable_playlist p
      LEFT JOIN LATERAL (
        SELECT COUNT(*) AS count
        FROM virtual_ad_playback_events e
        WHERE e.event_type = 'play_started'
          AND e.metadata->>'bookingId' = p.booking_id::text
          AND e.occurred_at >= NOW() - INTERVAL '1 hour'
      ) plays ON TRUE
      WHERE p.display_key = ${displayKey}
        AND p.world_id = ${worldId}::uuid
        AND p.city_id = ${city}
        AND COALESCE(plays.count, 0) < p.max_plays_per_hour
      ORDER BY p.starts_at ASC, p.booking_id ASC
      LIMIT 60
    `;
    return NextResponse.json({ items: rows }, {
      headers: { "Cache-Control": "no-store, private" }
    });
  } catch (error) {
    console.error("Ad display playlist lookup failed", error);
    return NextResponse.json({ error: "Ad display playlist is unavailable" }, { status: 503 });
  }
}
