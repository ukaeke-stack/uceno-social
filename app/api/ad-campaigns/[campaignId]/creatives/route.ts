import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { readSession } from "@/lib/session";

export const runtime = "nodejs";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const KEY = /^[a-zA-Z0-9][a-zA-Z0-9._/-]{0,179}$/;
const limits: Record<string, number> = {
  short_promo: 30, standard_product: 60, product_demo: 90,
  service_explanation: 90, premium_business: 120, exclusive_takeover: 180
};

export async function GET(_request: NextRequest, context: { params: Promise<{ campaignId: string }> }) {
  const session = await readSession();
  if (!session) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  const { campaignId } = await context.params;
  if (!UUID.test(campaignId)) return NextResponse.json({ error: "Invalid campaignId" }, { status: 400 });
  try {
    const sql = getDb();
    const rows = await sql`
      SELECT cr.id, cr.media_type AS "mediaType", cr.mime_type AS "mimeType",
        cr.duration_seconds AS "durationSeconds", cr.slot_duration_seconds AS "slotDurationSeconds",
        cr.has_audio AS "hasAudio", cr.captions_asset_key AS "captionsAssetKey",
        cr.moderation_status AS "moderationStatus", cr.created_at AS "createdAt"
      FROM virtual_ad_creatives cr
      JOIN virtual_ad_campaigns c ON c.id = cr.campaign_id
      WHERE c.id = ${campaignId}::uuid AND c.advertiser_user_id = ${session.id}::uuid
      ORDER BY cr.created_at DESC
    `;
    return NextResponse.json({ creatives: rows }, { headers: { "Cache-Control": "no-store, private" } });
  } catch (error) {
    console.error("Advertiser creative list failed", error);
    return NextResponse.json({ error: "Creative service unavailable. Apply migration 044." }, { status: 503 });
  }
}

export async function POST(request: NextRequest, context: { params: Promise<{ campaignId: string }> }) {
  const session = await readSession();
  if (!session) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  const { campaignId } = await context.params;
  if (!UUID.test(campaignId)) return NextResponse.json({ error: "Invalid campaignId" }, { status: 400 });
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Expected object");
    body = parsed as Record<string, unknown>;
  } catch { return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 }); }

  const mediaType = body.mediaType;
  const mimeType = body.mimeType;
  const assetKey = body.assetKey;
  const duration = body.durationSeconds;
  const slot = body.slotDurationSeconds ?? 10;
  const hasAudio = body.hasAudio === true;
  const captions = body.captionsAssetKey;
  if (!["image", "video", "animation"].includes(String(mediaType)) ||
      typeof mimeType !== "string" || typeof assetKey !== "string" || !KEY.test(assetKey) ||
      assetKey.split("/").some(p => p === "." || p === "..") ||
      !Number.isInteger(slot) || Number(slot) < 5 || Number(slot) > 180 ||
      (mediaType === "image" && (!["image/jpeg","image/png","image/webp"].includes(mimeType) || duration !== undefined || hasAudio)) ||
      (mediaType === "video" && (mimeType !== "video/mp4" || !Number.isInteger(duration) || Number(duration) < 1 || Number(duration) > 180)) ||
      (mediaType === "animation" && (mimeType !== "image/gif" || !Number.isInteger(duration) || Number(duration) < 1 || Number(duration) > 180 || hasAudio)) ||
      (captions !== undefined && captions !== null && (typeof captions !== "string" || !KEY.test(captions)))) {
    return NextResponse.json({ error: "Invalid creative metadata or unsupported media format" }, { status: 400 });
  }

  try {
    const sql = getDb();
    const campaigns = await sql`
      SELECT advertiser_category AS category FROM virtual_ad_campaigns
      WHERE id = ${campaignId}::uuid AND advertiser_user_id = ${session.id}::uuid
        AND status IN ('draft','pending_review')
      LIMIT 1
    `;
    if (!campaigns.length) return NextResponse.json({ error: "Editable campaign not found" }, { status: 404 });
    if (mediaType === "video" && Number(duration) > limits[campaigns[0].category])
      return NextResponse.json({ error: "Video exceeds the duration limit for this campaign category", maxDurationSeconds: limits[campaigns[0].category] }, { status: 400 });
    const rows = await sql`
      INSERT INTO virtual_ad_creatives
        (campaign_id, asset_key, media_type, mime_type, duration_seconds,
         slot_duration_seconds, has_audio, captions_asset_key)
      VALUES (${campaignId}::uuid, ${assetKey}, ${mediaType}, ${mimeType},
        ${mediaType === "image" ? null : Number(duration)},
        ${Number(slot)}, ${hasAudio}, ${typeof captions === "string" ? captions : null})
      RETURNING id, media_type AS "mediaType", duration_seconds AS "durationSeconds",
        moderation_status AS "moderationStatus", created_at AS "createdAt"
    `;
    return NextResponse.json({ creative: rows[0], publication: { enabled: false, note: "Creative is pending moderation; asset storage upload and moderation approval are separate required steps." } }, { status: 201, headers: { "Cache-Control": "no-store, private" } });
  } catch (error) {
    console.error("Creative submission failed", error);
    return NextResponse.json({ error: "Creative could not be submitted. Check migration 044 and campaign state." }, { status: 503 });
  }
}
