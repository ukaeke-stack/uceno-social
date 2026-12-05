import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { readWorldClientSession } from "@/lib/world-client-session";
import { parseAvatarIdentityPayload } from "@/lib/avatar-identity-payload.js";

export const runtime = "nodejs";
type Context = { params: Promise<{ worldId: string }> };

/**
 * The selected character is account-scoped, not world-scoped. The world route
 * only supplies the authenticated UCENO web/Unity session boundary.
 */
export async function GET(request: NextRequest, { params }: Context) {
  const { worldId } = await params;
  const session = await readWorldClientSession(request, worldId);
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

  try {
    const sql = getDb();
    const [identity, catalogue] = await Promise.all([
      sql`SELECT identity.character_id AS "characterId",
          identity.version::text AS version,
          identity.updated_at AS "updatedAt",
          catalogue.display_name AS "displayName",
          catalogue.asset_key AS "assetKey",
          catalogue.asset_version AS "assetVersion",
          catalogue.rig_profile AS "rigProfile",
          (catalogue.character_id IS NOT NULL) AS "characterAvailable"
        FROM user_avatar_identity AS identity
        LEFT JOIN avatar_character_catalog AS catalogue
          ON catalogue.character_id = identity.character_id
          AND catalogue.enabled = TRUE
        WHERE identity.user_id = ${session.id}::uuid
        LIMIT 1`,
      sql`SELECT character_id AS "characterId", display_name AS "displayName",
          asset_key AS "assetKey", asset_version AS "assetVersion",
          rig_profile AS "rigProfile"
        FROM avatar_character_catalog
        WHERE enabled = TRUE
        ORDER BY display_name ASC
        LIMIT 100`,
    ]);
    return NextResponse.json({
      identity: identity[0] ?? null,
      availableCharacters: catalogue,
    }, { headers: { "Cache-Control": "no-store, private" } });
  } catch (error) {
    console.error("Avatar identity load failed", error);
    return NextResponse.json({ error: "Avatar identity is unavailable" }, { status: 503 });
  }
}

export async function PUT(request: NextRequest, { params }: Context) {
  const { worldId } = await params;
  const session = await readWorldClientSession(request, worldId);
  if (!session) return NextResponse.json({ error: "Authentication required" }, { status: 401 });

  const header = request.headers.get("content-length");
  const declaredLength = header === null ? null : Number(header);
  const parsed = await parseAvatarIdentityPayload(request.body, declaredLength);
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: parsed.status });
  }

  try {
    const sql = getDb();
    const approved = await sql`SELECT character_id AS "characterId"
      FROM avatar_character_catalog
      WHERE character_id = ${parsed.characterId} AND enabled = TRUE
      LIMIT 1`;
    if (approved.length === 0) {
      return NextResponse.json({ error: "Avatar character is not available" }, { status: 422 });
    }

    const rows = parsed.expectedVersion === 0
      ? await sql`INSERT INTO user_avatar_identity
          (user_id, character_id, version, created_at, updated_at)
          VALUES (${session.id}::uuid, ${parsed.characterId}, 1, NOW(), NOW())
          ON CONFLICT (user_id) DO NOTHING
          RETURNING character_id AS "characterId", version::text AS version,
            updated_at AS "updatedAt"`
      : await sql`UPDATE user_avatar_identity
          SET character_id = ${parsed.characterId},
              version = version + 1,
              updated_at = NOW()
          WHERE user_id = ${session.id}::uuid
            AND version = ${parsed.expectedVersion}
          RETURNING character_id AS "characterId", version::text AS version,
            updated_at AS "updatedAt"`;

    if (rows.length === 0) {
      const current = await sql`SELECT version::text AS version
        FROM user_avatar_identity WHERE user_id = ${session.id}::uuid LIMIT 1`;
      return NextResponse.json({
        error: "Avatar identity changed on another session. Reload before selecting again.",
        version: current[0]?.version ?? "0",
      }, { status: 409, headers: { "Cache-Control": "no-store, private" } });
    }

    return NextResponse.json({ saved: true, identity: rows[0] },
      { headers: { "Cache-Control": "no-store, private" } });
  } catch (error) {
    console.error("Avatar identity save failed", error);
    return NextResponse.json({ error: "Avatar identity could not be saved" }, { status: 503 });
  }
}
