import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { readWorldApiSession } from "@/lib/world-api-session";

export const runtime = "nodejs";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{12}$/i;
const EVENT_TYPES = new Set(["play_started", "play_completed", "click", "audio_unmuted", "audio_muted", "playback_error"]);

type Context = { params: Promise<{ displayKey: string }> };

// Events are accepted only for a booking currently present in the approved,
// paid, moderated playlist. The client cannot report events for arbitrary IDs.
export async function POST(request: NextRequest, context: Context) {
  const session = await readWorldApiSession(request);
  if (!session) return NextResponse.json({ error: "A valid in-world session is required" }, { status: 401 });

  const { displayKey } = await context.params;
  if (!displayKey || displayKey.length > 120) {
    return NextResponse.json({ error: "Invalid display key" }, { status: 400 });
  }

  let body: Record<string, unknown>;
  try {
    const value: unknown = await request.json();
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid body");
    body = value as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { bookingId, campaignId, creativeId, displayId, eventKey, eventType } = body;
  if (typeof bookingId !== "string" || !UUID.test(bookingId) ||
      typeof campaignId !== "string" || !UUID.test(campaignId) ||
      typeof creativeId !== "string" || !UUID.test(creativeId) ||
      typeof displayId !== "string" || !UUID.test(displayId) ||
      typeof eventKey !== "string" || !/^[a-zA-Z0-9_-]{12,100}$/.test(eventKey) ||
      typeof eventType !== "string" || !EVENT_TYPES.has(eventType)) {
    return NextResponse.json({ error: "Invalid playback event" }, { status: 400 });
  }

  try {
    const sql = getDb();
    const inserted = await sql`
      INSERT INTO virtual_ad_playback_events
        (event_key, display_id, campaign_id, creative_id, user_id, event_type, metadata)
      SELECT ${eventKey}, p.display_id, p.campaign_id, p.creative_id,
        ${session.id}::uuid, ${eventType},
        jsonb_build_object('bookingId', p.booking_id::text)
      FROM virtual_ad_servable_playlist p
      WHERE p.booking_id = ${bookingId}::uuid
        AND p.campaign_id = ${campaignId}::uuid
        AND p.creative_id = ${creativeId}::uuid
        AND p.display_id = ${displayId}::uuid
        AND p.display_key = ${displayKey}
        AND p.world_id = ${session.worldId}::uuid
      ON CONFLICT (event_key) DO NOTHING
      RETURNING id
    `;
    if (!inserted.length) {
      return NextResponse.json({ accepted: false, reason: "Booking is not currently eligible or event was already recorded" }, { status: 409 });
    }
    return NextResponse.json({ accepted: true }, { status: 201, headers: { "Cache-Control": "no-store, private" } });
  } catch (error) {
    console.error("Ad playback event write failed", error);
    return NextResponse.json({ error: "Playback event could not be recorded" }, { status: 503 });
  }
}
