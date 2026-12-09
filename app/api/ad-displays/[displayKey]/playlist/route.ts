import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";

// Read-only display feed. The database view filters unapproved, unpaid,
// unmoderated, paused, expired and disabled inventory.
export async function GET(request: NextRequest, context: { params: Promise<{ displayKey: string }> }) {
  const { displayKey } = await context.params;
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]{0,119}$/.test(displayKey))
    return NextResponse.json({ error: "Invalid display key" }, { status: 400 });
  const cityId = request.nextUrl.searchParams.get("city");\n  const worldId = request.nextUrl.searchParams.get("worldId");\n  if (!worldId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(worldId))\n    return NextResponse.json({ error: "A valid worldId is required" }, { status: 400 });
  if (cityId && !["meridian","solstice","verdant","nexus","aurora","saffron","monsoon","eclipse","origin","atlas"].includes(cityId))
    return NextResponse.json({ error: "Invalid city" }, { status: 400 });
  try {
    const sql = getDb();
    const items = await sql`
      SELECT booking_id AS "bookingId", display_id AS "displayId",
        campaign_id AS "campaignId", creative_id AS "creativeId",
        asset_key AS "assetKey", media_type AS "mediaType", mime_type AS "mimeType",
        duration_seconds AS "durationSeconds", slot_duration_seconds AS "slotDurationSeconds",
        has_audio AS "hasAudio", captions_asset_key AS "captionsAssetKey",
        frequency_weight AS "frequencyWeight", max_plays_per_hour AS "maxPlaysPerHour",
        exclusive_takeover AS "exclusiveTakeover", starts_at AS "startsAt", ends_at AS "endsAt"
      FROM virtual_ad_servable_playlist
      WHERE display_key = ${displayKey}
        AND (${cityId}::text IS NULL OR city_id = ${cityId})
      ORDER BY exclusive_takeover DESC, frequency_weight DESC, starts_at ASC
      LIMIT 100
    `;
    return NextResponse.json({ items, playbackPolicy: { autoplayMuted: true, oneAudibleAdPerViewer: true, stopAudioWhenNotViewed: true } }, {
      headers: { "Cache-Control": "public, max-age=5, stale-while-revalidate=10" }
    });
  } catch (error) {
    console.error("Billboard playlist unavailable", error);
    return NextResponse.json({ error: "Advertising playlist unavailable. Apply migration 044." }, { status: 503 });
  }
}
