import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { readSession } from "@/lib/session";

export const runtime = "nodejs";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function PATCH(request: NextRequest, context: { params: Promise<{ broadcastId: string }> }) {
  const session = await readSession();
  if (!session) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  const allowed = (process.env.ADMIN_USER_IDS ?? "").split(",").map(x => x.trim().toLowerCase());
  if (!allowed.includes(session.id.toLowerCase()))
    return NextResponse.json({ error: "Emergency broadcast administrator access required" }, { status: 403 });
  const { broadcastId } = await context.params;
  if (!UUID.test(broadcastId)) return NextResponse.json({ error: "Invalid broadcastId" }, { status: 400 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }
  if (!body || typeof body !== "object" || (body as { action?: unknown }).action !== "end")
    return NextResponse.json({ error: "Only the end action is supported" }, { status: 400 });
  try {
    const sql = getDb();
    const rows = await sql.begin(async tx => {
      const ended = await tx`
        UPDATE virtual_emergency_broadcasts SET status = 'ended', ended_at = NOW(), ends_at = NOW()
        WHERE id = ${broadcastId}::uuid AND status = 'live'
        RETURNING id, title, status, ended_at AS "endedAt"
      `;
      if (ended.length) await tx`
        INSERT INTO virtual_emergency_broadcast_audit(broadcast_id, actor_user_id, action)
        VALUES (${broadcastId}::uuid, ${session.id}::uuid, 'ended')
      `;
      return ended;
    });
    if (!rows.length) return NextResponse.json({ error: "Live broadcast not found" }, { status: 404 });
    return NextResponse.json({ broadcast: rows[0] }, { headers: { "Cache-Control": "no-store, private" } });
  } catch (error) {
    console.error("Emergency broadcast end failed", error);
    return NextResponse.json({ error: "Broadcast could not be ended" }, { status: 503 });
  }
}
