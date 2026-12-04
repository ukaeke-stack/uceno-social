import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { readWorldClientSession } from "@/lib/world-client-session";

export const runtime = "nodejs";
type Context = { params: Promise<{ worldId: string }> };
const KEYS = ["skin", "hair", "top", "trousers", "shoes"] as const;
const MAX_APPEARANCE_BODY_BYTES = 4096;
type Appearance = Record<(typeof KEYS)[number], string>;

function validAppearance(value: unknown): value is Appearance {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const item = value as Record<string, unknown>;
  return Object.keys(item).length === KEYS.length &&
    KEYS.every((key) => typeof item[key] === "string" && /^#[0-9a-fA-F]{6}$/.test(item[key] as string));
}

function validAppearanceEnvelope(value: unknown): value is { appearance: Appearance } {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const envelope = value as Record<string, unknown>;
  return Object.keys(envelope).length === 1 &&
    Object.prototype.hasOwnProperty.call(envelope, "appearance") &&
    validAppearance(envelope.appearance);
}

export async function GET(request: NextRequest, { params }: Context) {
  const { worldId } = await params;
  const session = await readWorldClientSession(request, worldId);
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  try {
    const sql = getDb();
    const rows = await sql`SELECT appearance, version, updated_at AS "updatedAt"
      FROM user_avatar_appearances WHERE user_id = ${session.id}::uuid LIMIT 1`;
    return NextResponse.json({ appearance: rows[0]?.appearance ?? null,
      version: rows[0]?.version ?? 0, updatedAt: rows[0]?.updatedAt ?? null },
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
  // Reject a declared oversized body early, but enforce the limit against the
  // actual streamed bytes as Content-Length is not authoritative.
  const declaredLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > MAX_APPEARANCE_BODY_BYTES)
    return NextResponse.json({ error: "Appearance payload is too large" }, { status: 413 });

  const reader = request.body?.getReader();
  if (!reader)
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });

  const chunks: Uint8Array[] = [];
  let totalBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_APPEARANCE_BODY_BYTES) {
        await reader.cancel();
        return NextResponse.json({ error: "Appearance payload is too large" }, { status: 413 });
      }
      chunks.push(value);
    }
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const bytes = new Uint8Array(totalBytes);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }

  let body: unknown;
  try {
    body = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!validAppearanceEnvelope(body))
    return NextResponse.json({ error: "Invalid appearance palette" }, { status: 400 });

  try {
    const sql = getDb();
    const rows = await sql`INSERT INTO user_avatar_appearances (user_id, appearance, version, updated_at)
      VALUES (${session.id}::uuid, ${JSON.stringify(body.appearance)}::jsonb, 1, NOW())
      ON CONFLICT (user_id) DO UPDATE SET
        appearance = EXCLUDED.appearance,
        version = user_avatar_appearances.version + 1,
        updated_at = NOW()
      RETURNING version, updated_at AS "updatedAt"`;
    return NextResponse.json({ saved: true, ...rows[0] },
      { headers: { "Cache-Control": "no-store, private" } });
  } catch (error) {
    console.error("Avatar appearance save failed", error);
    return NextResponse.json({ error: "Appearance could not be saved" }, { status: 503 });
  }
}
