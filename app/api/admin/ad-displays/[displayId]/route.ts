import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { readSession } from "@/lib/session";

export const runtime = "nodejs";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function PATCH(request: NextRequest, context: { params: Promise<{ displayId: string }> }) {
  const session = await readSession();
  if (!session) return NextResponse.json({ error: "Sign in required" }, { status: 401 });
  const admins = (process.env.ADMIN_USER_IDS ?? "").split(",").map(value => value.trim().toLowerCase());
  if (!admins.includes(session.id.toLowerCase()))
    return NextResponse.json({ error: "Platform administrator access required" }, { status: 403 });
  const { displayId } = await context.params;
  if (!UUID.test(displayId)) return NextResponse.json({ error: "Invalid displayId" }, { status: 400 });
  let body: unknown;
  try { body = await request.json(); } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }
  if (!body || typeof body !== "object" ||
      !["verify_and_enable","disable"].includes(String((body as { action?: unknown }).action)))
    return NextResponse.json({ error: "Only verify_and_enable or disable actions are supported" }, { status: 400 });

  try {
    const sql = getDb();
    const action = (body as { action: string }).action;
    const rows = action === "verify_and_enable"
      ? await sql`
          UPDATE virtual_ad_displays
          SET enabled = TRUE, placement_verified_at = NOW(),
              placement_verified_by = ${session.id}::uuid, updated_at = NOW()
          WHERE id = ${displayId}::uuid
          RETURNING id, display_key AS "displayKey", enabled,
            placement_verified_at AS "placementVerifiedAt"
        `
      : await sql`
          UPDATE virtual_ad_displays SET enabled = FALSE, updated_at = NOW()
          WHERE id = ${displayId}::uuid
          RETURNING id, display_key AS "displayKey", enabled,
            placement_verified_at AS "placementVerifiedAt"
        `;
    if (!rows.length) return NextResponse.json({ error: "Display not found" }, { status: 404 });
    return NextResponse.json({
      display: rows[0],
      note: action === "verify_and_enable"
        ? "Administrator attested that the real scene object and placement were inspected. This does not create or substitute for a 3D billboard/glass mesh."
        : "Display disabled; no new advertisements will be served."
    }, { headers: { "Cache-Control": "no-store, private" } });
  } catch (error) {
    console.error("Display inventory update failed", error);
    return NextResponse.json({ error: "Display inventory update unavailable. Apply migration 044." }, { status: 503 });
  }
}
