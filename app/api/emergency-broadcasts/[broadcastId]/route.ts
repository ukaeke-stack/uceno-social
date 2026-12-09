import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { readSession } from "@/lib/session";
import { SignJWT } from "jose";

export const runtime = "nodejs";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function terminateLiveKitRoom(room: string) {
  const url = process.env.LIVEKIT_URL;
  const key = process.env.LIVEKIT_API_KEY;
  const secret = process.env.LIVEKIT_API_SECRET;
  if (!url || !key || !secret) return false;
  const token = await new SignJWT({ video: { roomAdmin: true, room } })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer(key).setSubject("uceno-emergency-operator")
    .setIssuedAt().setExpirationTime("60s")
    .sign(new TextEncoder().encode(secret));
  const endpoint = new URL(url);
  endpoint.protocol = endpoint.protocol === "wss:" ? "https:" : "http:";
  endpoint.pathname = "/twirp/livekit.RoomService/DeleteRoom";
  endpoint.search = "";
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({ room })
  });
  return response.ok || response.status === 404;
}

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
    const current = await sql`
      SELECT stream_room AS "streamRoom" FROM virtual_emergency_broadcasts
      WHERE id = ${broadcastId}::uuid AND status = 'live' LIMIT 1
    `;
    if (!current.length) return NextResponse.json({ error: "Live broadcast not found" }, { status: 404 });
    const streamTerminated = await terminateLiveKitRoom(current[0].streamRoom).catch(error => {
      console.error("LiveKit emergency room termination failed", error);
      return false;
    });
    const rows = await sql`
      WITH ended AS (
        UPDATE virtual_emergency_broadcasts SET status = 'ended', ended_at = NOW(), ends_at = NOW()
        WHERE id = ${broadcastId}::uuid AND status = 'live'
        RETURNING id, title, status, ended_at
      ), audit AS (
        INSERT INTO virtual_emergency_broadcast_audit(broadcast_id, actor_user_id, action, detail)
        SELECT id, ${session.id}::uuid, 'ended',
          ${JSON.stringify({ streamTerminated })}::jsonb
        FROM ended
        RETURNING broadcast_id
      )
      SELECT id, title, status, ended_at AS "endedAt" FROM ended
    `;
    if (!rows.length) return NextResponse.json({ error: "Broadcast was already ended" }, { status: 409 });
    return NextResponse.json({ broadcast: rows[0], streamTerminated }, { headers: { "Cache-Control": "no-store, private" } });
  } catch (error) {
    console.error("Emergency broadcast end failed", error);
    return NextResponse.json({ error: "Broadcast could not be ended" }, { status: 503 });
  }
}
