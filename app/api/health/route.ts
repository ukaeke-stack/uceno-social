import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const sql = getDb();
    await sql`SELECT 1`;
    return NextResponse.json(
      { status: "ok", checks: { database: "ok" } },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch {
    // Deliberately omit connection details and provider errors from this public endpoint.
    return NextResponse.json(
      { status: "unavailable", checks: { database: "unavailable" } },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
