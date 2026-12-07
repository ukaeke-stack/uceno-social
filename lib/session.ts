import { SignJWT, jwtVerify } from "jose";
import { getSessionIdForRevocation, isSessionId } from "@/lib/session-token.mjs";
import { normalizeSessionRetentionDays } from "@/lib/session-retention.mjs";
import { cookies, headers } from "next/headers";
import { getDb } from "@/lib/db";

const COOKIE_NAME = "uceno_session";
const MAX_AGE = 60 * 60 * 24 * 7;

function classifyDevice(userAgent: string) {
  const value = userAgent.toLowerCase();
  if (!value) return "unknown";
  const mobile = /android|iphone|ipad|mobile/.test(value);
  const browser = value.includes("edg/") ? "edge"
    : value.includes("firefox/") ? "firefox"
    : value.includes("chrome/") ? "chrome"
    : value.includes("safari/") ? "safari"
    : "other";
  return (mobile ? "mobile_" : "desktop_") + browser;
}

function secretKey() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("SESSION_SECRET must be at least 32 characters");
  return new TextEncoder().encode(secret);
}

export async function createSession(user: { id: string; handle: string }) {
  const sessionId = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + MAX_AGE * 1000);

  // Validate configuration and sign before writing the registry row. This avoids
  // orphaned rows when SESSION_SECRET is missing or token signing fails.
  const key = secretKey();
  const token = await new SignJWT({ handle: user.handle })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setJti(sessionId)
    .setIssuedAt()
    .setExpirationTime(Math.floor(expiresAt.getTime() / 1000))
    .sign(key);

  // Persist before issuing the bearer cookie. A database failure must not
  // leave the caller with an authenticated token.
  const requestHeaders = await headers();
  const deviceLabel = classifyDevice((requestHeaders.get("user-agent") || "").slice(0, 512));
  const sql = getDb();
  await sql`INSERT INTO user_sessions (id, user_id, expires_at, device_label)
    VALUES (${sessionId}::uuid, ${user.id}::uuid, ${expiresAt}, ${deviceLabel})`;

  const jar = await cookies();
  jar.set(COOKIE_NAME, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: MAX_AGE });
}

export async function readSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE_NAME)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ["HS256"] });
    if (!payload.sub || typeof payload.handle !== "string" || !isSessionId(payload.jti)) return null;

    const sql = getDb();
    const accounts = await sql`SELECT u.moderation_status AS "moderationStatus", u.suspended_until AS "suspendedUntil"
      FROM user_sessions s
      INNER JOIN users u ON u.id = s.user_id
      WHERE s.id = ${payload.jti}::uuid
        AND s.user_id = ${payload.sub}::uuid
        AND s.revoked_at IS NULL
        AND s.expires_at > NOW()
      LIMIT 1`;
    if (!accounts.length || accounts[0].moderationStatus === "disabled") return null;
    if (accounts[0].moderationStatus === "suspended") {
      const until = accounts[0].suspendedUntil ? new Date(accounts[0].suspendedUntil).getTime() : Number.POSITIVE_INFINITY;
      if (until > Date.now()) return null;
      await sql`UPDATE users SET moderation_status = 'active', suspended_until = NULL,
        moderation_note = NULL, moderated_at = NOW() WHERE id = ${payload.sub}::uuid AND moderation_status = 'suspended'`;
    }
    return { id: payload.sub, handle: payload.handle, sessionId: payload.jti };
  } catch { return null; }
}

// Run from a trusted maintenance worker, never from a public request handler.
// Keep revoked/expired records for a bounded audit window, then delete them.
export async function pruneOldSessions(retentionDays = 30) {
  const days = normalizeSessionRetentionDays(retentionDays);
  const sql = getDb();
  // Bound each invocation to limit lock duration and WAL growth on large registries.
  const deleted = await sql`DELETE FROM user_sessions
    WHERE id IN (
      SELECT id FROM user_sessions
      WHERE (revoked_at IS NOT NULL AND revoked_at < NOW() - make_interval(days => ${days}))
         OR (revoked_at IS NULL AND expires_at < NOW() - make_interval(days => ${days}))
      ORDER BY COALESCE(revoked_at, expires_at) ASC
      LIMIT 1000
    )
    RETURNING id`;
  return deleted.length;
}

export async function revokeAllSessionsForUser(userId: string) {
  const sql = getDb();
  await sql`UPDATE user_sessions SET revoked_at = NOW()
    WHERE user_id = ${userId}::uuid AND revoked_at IS NULL`;
}

export async function clearSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE_NAME)?.value;
  let sessionId: string | null = null;

  if (token) {
    try {
      sessionId = await getSessionIdForRevocation(token, secretKey());
    } catch {
      // An invalid cookie still needs to be cleared locally; never revoke from
      // claims whose token signature could not be verified.
    }
  }

  try {
    if (sessionId) {
      const sql = getDb();
      await sql`UPDATE user_sessions SET revoked_at = NOW()
        WHERE id = ${sessionId}::uuid AND revoked_at IS NULL`;
    }
  } finally {
    jar.set(COOKIE_NAME, "", { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 0 });
  }
}
