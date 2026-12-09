import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { readSession } from "@/lib/session";

export const runtime = "nodejs";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: NextRequest) {
  const session = await readSession();
  if (!session) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Expected object");
    body = parsed as Record<string, unknown>;
  } catch { return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 }); }

  const { campaignId, displayId, creativeId } = body;
  const startsAt = typeof body.startsAt === "string" ? new Date(body.startsAt) : new Date(NaN);
  const endsAt = typeof body.endsAt === "string" ? new Date(body.endsAt) : new Date(NaN);
  const frequencyWeight = body.frequencyWeight ?? 1;
  const maxPlaysPerHour = body.maxPlaysPerHour ?? 12;
  const exclusiveTakeover = body.exclusiveTakeover === true;
  if (typeof campaignId !== "string" || !UUID.test(campaignId) ||
      typeof displayId !== "string" || !UUID.test(displayId) ||
      typeof creativeId !== "string" || !UUID.test(creativeId) ||
      !Number.isFinite(startsAt.getTime()) || !Number.isFinite(endsAt.getTime()) ||
      startsAt.getTime() < Date.now() + 60_000 || endsAt <= startsAt ||
      !Number.isInteger(frequencyWeight) || Number(frequencyWeight) < 1 || Number(frequencyWeight) > 10 ||
      !Number.isInteger(maxPlaysPerHour) || Number(maxPlaysPerHour) < 1 || Number(maxPlaysPerHour) > 120) {
    return NextResponse.json({ error: "Invalid booking fields" }, { status: 400 });
  }
  if (exclusiveTakeover && endsAt.getTime() - startsAt.getTime() > 24 * 60 * 60 * 1000)
    return NextResponse.json({ error: "Exclusive takeovers are limited to 24 hours per booking" }, { status: 400 });

  try {
    const sql = getDb();
    const rows = await sql`
      SELECT c.id, c.world_id AS "worldId", c.status AS "campaignStatus", c.review_status AS "reviewStatus",
        c.payment_verified_at AS "paymentVerifiedAt", cr.moderation_status AS "moderationStatus",
        cr.duration_seconds AS "durationSeconds", cr.media_type AS "mediaType",
        d.max_video_seconds AS "displayVideoLimit"
      FROM virtual_ad_campaigns c
      JOIN virtual_ad_creatives cr ON cr.campaign_id = c.id
      JOIN virtual_ad_displays d ON d.id = ${displayId}::uuid
      WHERE c.id = ${campaignId}::uuid
        AND c.advertiser_user_id = ${session.id}::uuid
        AND cr.id = ${creativeId}::uuid
        AND d.enabled = TRUE
      LIMIT 1
    `;
    const item = rows[0];
    if (!item) return NextResponse.json({ error: "Campaign, creative or enabled display not found" }, { status: 404 });
    if (item.campaignStatus !== "active" || item.reviewStatus !== "approved" || !item.paymentVerifiedAt || item.moderationStatus !== "approved")
      return NextResponse.json({ error: "Booking requires campaign approval, verified payment and approved creative moderation" }, { status: 409 });
    if (item.mediaType === "video" && item.durationSeconds > item.displayVideoLimit)
      return NextResponse.json({ error: "Creative exceeds this display's video duration limit" }, { status: 400 });
    const created = await sql`
      INSERT INTO virtual_ad_display_bookings
        (campaign_id, display_id, creative_id, starts_at, ends_at,
         frequency_weight, max_plays_per_hour, exclusive_takeover, status)
      VALUES (${campaignId}::uuid, ${displayId}::uuid, ${creativeId}::uuid,
        ${startsAt.toISOString()}::timestamptz, ${endsAt.toISOString()}::timestamptz,
        ${Number(frequencyWeight)}, ${Number(maxPlaysPerHour)}, ${exclusiveTakeover}, 'active')
      RETURNING id, starts_at AS "startsAt", ends_at AS "endsAt",
        frequency_weight AS "frequencyWeight", max_plays_per_hour AS "maxPlaysPerHour",
        exclusive_takeover AS "exclusiveTakeover", status
    `;
    return NextResponse.json({ booking: created[0], note: "Booking is scheduled. The playlist begins serving it only during the approved time window." }, { status: 201, headers: { "Cache-Control": "no-store, private" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message.includes("exclusive_ad_takeover_conflicts") || message.includes("23P01"))
      return NextResponse.json({ error: "This exclusive takeover conflicts with another reservation" }, { status: 409 });
    console.error("Advertising booking failed", error);
    return NextResponse.json({ error: "Booking could not be created. Apply migration 044." }, { status: 503 });
  }
}
