import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { readWorldClientSession } from "@/lib/world-client-session";
import { parseAppearancePayload } from "@/lib/avatar-appearance-payload.js";

export const runtime = "nodejs";
type Context = { params: Promise<{ worldId: string }> };

export async function GET(request: NextRequest, { params }: Context) {
  const { worldId } = await params;
  const session = await readWorldClientSession(request, worldId);
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  try {
    const sql = getDb();
    const rows = await sql`SELECT appearance, version::text AS version, updated_at AS "updatedAt"
      FROM user_avatar_appearances WHERE user_id = ${session.id}::uuid LIMIT 1`;
    return NextResponse.json({ appearance: rows[0]?.appearance ?? null,
      version: rows[0]?.version ?? "0", updatedAt: rows[0]?.updatedAt ?? null },
      { headers: { "Cache-Control": "no-store, private" } });
  } catch (error) {
    console.error("Avatar appearance load failed", error);
    return NextResponse.json({ error: "Appearance is unavailable" }, { status: 503 });
  }
}

export async function PUT(request: NextRequest, { params }: Context) {
  const { worldId } = await params;
  const session = await readWorldClientSession(request, worldId);
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  const declaredLengthHeader = request.headers.get("content-length");
  const declaredLength = declaredLengthHeader === null ? null : Number(declaredLengthHeader);
  const parsed = await parseAppearancePayload(request.body, declaredLength);
  if (!parsed.ok)
    return NextResponse.json({ error: parsed.error }, { status: parsed.status });


  try {
    const sql = getDb();
    const rows = parsed.expectedVersion === 0
      ? await sql`INSERT INTO user_avatar_appearances (user_id, appearance, version, updated_at)
          VALUES (${session.id}::uuid, ${JSON.stringify(parsed.appearance)}::jsonb, 1, NOW())
          ON CONFLICT (user_id) DO NOTHING
          RETURNING version::text AS version, updated_at AS "updatedAt"`
      : await sql`UPDATE user_avatar_appearances
          SET appearance = ${JSON.stringify(parsed.appearance)}::jsonb,
              version = version + 1,
              updated_at = NOW()
          WHERE user_id = ${session.id}::uuid AND version = ${parsed.expectedVersion}
          RETURNING version::text AS version, updated_at AS "updatedAt"`;
    if (rows.length === 0) {
      const current = await sql`SELECT version::text AS version FROM user_avatar_appearances
        WHERE user_id = ${session.id}::uuid LIMIT 1`;
      return NextResponse.json({
        error: "Appearance changed on another session. Reload before saving again.",
        version: current[0]?.version ?? "0",
      }, { status: 409, headers: { "Cache-Control": "no-store, private" } });
    }
    return NextResponse.json({ saved: true, ...rows[0] },
      { headers: { "Cache-Control": "no-store, private" } });
  } catch (error) {
    console.error("Avatar appearance save failed", error);
    return NextResponse.json({ error: "Appearance could not be saved" }, { status: 503 });
  }
}
