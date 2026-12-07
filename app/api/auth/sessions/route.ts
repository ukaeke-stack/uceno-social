import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { readSession } from "@/lib/session";

export const runtime = "nodejs";

function deviceLabel(userAgent: string | null) {
  const value = (userAgent || "").toLowerCase();
  const browser = value.includes("edg/") ? "Edge"
    : value.includes("firefox/") ? "Firefox"
    : value.includes("chrome/") && !value.includes("edg/") ? "Chrome"
    : value.includes("safari/") && !value.includes("chrome/") ? "Safari"
    : "Browser";
  const device = /android|iphone|ipad|mobile/.test(value) ? "Mobile"
    : /windows|macintosh|linux|x11/.test(value) ? "Desktop"
    : "Unknown device";
  return `${device} · ${browser}`;
}

export async function GET() {
  const session = await readSession();
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

  try {
    const sql = getDb();
    const rows = await sql`SELECT id, created_at AS "createdAt", expires_at AS "expiresAt",
      revoked_at AS "revokedAt", user_agent AS "userAgent"
      FROM user_sessions
      WHERE user_id = ${session.id}::uuid
      ORDER BY created_at DESC
      LIMIT 50`;
    return NextResponse.json({
      sessions: rows.map((row) => ({
        id: row.id,
        createdAt: row.createdAt,
        expiresAt: row.expiresAt,
        revokedAt: row.revokedAt,
        device: deviceLabel(row.userAgent),
        current: row.id === session.sessionId,
        active: !row.revokedAt && new Date(row.expiresAt).getTime() > Date.now(),
      })),
    });
  } catch (error) {
    console.error("UCENO session inventory error", error);
    return NextResponse.json({ error: "Session inventory is unavailable. Confirm migration 047 is applied." }, { status: 503 });
  }
}

export async function DELETE(request: NextRequest) {
  const session = await readSession();
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "A valid sessionId is required" }, { status: 400 });
  }

  const sessionId = body && typeof body === "object" && "sessionId" in body
    ? (body as { sessionId?: unknown }).sessionId
    : null;
  if (typeof sessionId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(sessionId)) {
    return NextResponse.json({ error: "A valid sessionId is required" }, { status: 400 });
  }
  if (sessionId === session.sessionId) {
    return NextResponse.json({ error: "Use logout to end the current session" }, { status: 409 });
  }

  try {
    const sql = getDb();
    const revoked = await sql`UPDATE user_sessions SET revoked_at = NOW()
      WHERE id = ${sessionId}::uuid
        AND user_id = ${session.id}::uuid
        AND revoked_at IS NULL
        AND expires_at > NOW()
      RETURNING id`;
    if (!revoked.length) return NextResponse.json({ error: "Active session not found" }, { status: 404 });
    return NextResponse.json({ ok: true, revokedSessionId: sessionId });
  } catch (error) {
    console.error("UCENO session revocation error", error);
    return NextResponse.json({ error: "Unable to revoke session" }, { status: 503 });
  }
}
