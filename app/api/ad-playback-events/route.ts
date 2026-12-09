import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { readSession } from "@/lib/session";

export const runtime = "nodejs";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const TYPES = ["impression","play_started","play_completed","click","audio_unmuted","audio_muted","playback_error"] as const;

export async function POST(request: NextRequest) {
  const session = await readSession();
  if (!session) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Expected object");
    body = parsed as Record<string, unknown>;
  } catch { return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 }); }
  const { displayId, campaignId, creativeId, eventKey, eventType } = body;
  if (typeof displayId !== "string" || !UUID.test(displayId) ||
      typeof campaignId !== "string" || !UUID.test(campaignId) ||
      typeof creativeId !== "string" || !UUID.test(creativeId) ||
      typeof eventKey !== "string" || !/^[a-zA-Z0-9_-]{16,100}$/.test(eventKey) ||
      !TYPES.includes(eventType as typeof TYPES[number])) {
    return NextResponse.json({ error: "Invalid playback event" }, { status: 400 });
  }
  try {
    const sql = getDb();
    const valid = await sql`
      SELECT 1 FROM virtual_ad_servable_playlist
      WHERE display_id = ${displayId}::uuid
        AND campaign_id = ${campaignId}::uuid
        AND creative_id = ${creativeId}::uuid
      LIMIT 1
    `;
    if (!valid.length) return NextResponse.json({ error: "Ad is not currently eligible for playback" }, { status: 409 });
    const rows = await sql`
      INSERT INTO virtual_ad_playback_events
        (event_key, display_id, campaign_id, creative_id, user_id, event_type)
      VALUES (${eventKey}, ${displayId}::uuid, ${campaignId}::uuid,
        ${creativeId}::uuid, ${session.id}::uuid, ${eventType})
      ON CONFLICT (event_key) DO NOTHING
      RETURNING id
    `;
    return NextResponse.json({ accepted: true, duplicate: rows.length === 0 }, { headers: { "Cache-Control": "no-store, private" } });
  } catch (error) {
    console.error("Ad playback event failed", error);
    return NextResponse.json({ error: "Playback event service unavailable. Apply migration 044." }, { status: 503 });
  }
}
