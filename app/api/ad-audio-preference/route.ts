import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { readSession } from "@/lib/session";

export const runtime = "nodejs";

export async function GET() {
  const session = await readSession();
  if (!session) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  try {
    const sql = getDb();
    const rows = await sql`SELECT allow_ad_audio AS "allowAdAudio" FROM virtual_ad_audio_preferences WHERE user_id = ${session.id}::uuid`;
    return NextResponse.json({ allowAdAudio: rows[0]?.allowAdAudio ?? true });
  } catch { return NextResponse.json({ error: "Audio preference service unavailable" }, { status: 503 }); }
}

export async function PUT(request: NextRequest) {
  const session = await readSession();
  if (!session) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }
  if (!body || typeof body !== "object" || typeof (body as { allowAdAudio?: unknown }).allowAdAudio !== "boolean")
    return NextResponse.json({ error: "allowAdAudio must be a boolean" }, { status: 400 });
  try {
    const sql = getDb();
    const rows = await sql`
      INSERT INTO virtual_ad_audio_preferences(user_id, allow_ad_audio, updated_at)
      VALUES (${session.id}::uuid, ${(body as { allowAdAudio: boolean }).allowAdAudio}, NOW())
      ON CONFLICT (user_id) DO UPDATE SET allow_ad_audio = EXCLUDED.allow_ad_audio, updated_at = NOW()
      RETURNING allow_ad_audio AS "allowAdAudio"
    `;
    return NextResponse.json(rows[0], { headers: { "Cache-Control": "no-store, private" } });
  } catch { return NextResponse.json({ error: "Audio preference service unavailable. Apply migration 044." }, { status: 503 }); }
}
