import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { getDb } from "@/lib/db";

const COOKIE_NAME = "uceno_session";
const MAX_AGE = 60 * 60 * 24 * 7;
const SESSION_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function secretKey() {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) throw new Error("SESSION_SECRET must be at least 32 characters");
  return new TextEncoder().encode(secret);
}

export async function createSession(user: { id: string; handle: string }) {
  const sessionId = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + MAX_AGE * 1000);
  const sql = getDb();

  // Persist the session before issuing its bearer token. If persistence fails,
  // the caller must not receive an authenticated cookie.
  await sql`INSERT INTO user_sessions (id, user_id, expires_at)
    VALUES (${sessionId}::uuid, ${user.id}::uuid, ${expiresAt})`;

  const token = await new SignJWT({ handle: user.handle })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user.id)
    .setJti(sessionId)
    .setIssuedAt()
    .setExpirationTime(Math.floor(expiresAt.getTime() / 1000))
    .sign(secretKey());

  const jar = await cookies();
  jar.set(COOKIE_NAME, token, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: MAX_AGE });
}

export async function readSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE_NAME)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ["HS256"] });
    if (!payload.sub || typeof payload.handle !== "string" || typeof payload.jti !== "string" || !SESSION_ID_PATTERN.test(payload.jti)) return null;

    const sql = getDb();
    const sessions = await sql`SELECT s.id
      FROM user_sessions s
      INNER JOIN users u ON u.id = s.user_id
      WHERE s.id = ${payload.jti}::uuid
        AND s.user_id = ${payload.sub}::uuid
        AND s.revoked_at IS NULL
        AND s.expires_at > NOW()
        AND u.moderation_status <> 'disabled'
      LIMIT 1`;
    if (!sessions.length) return null;

    const accounts = await sql`SELECT moderation_status AS "moderationStatus", suspended_until AS "suspendedUntil"
      FROM users WHERE id = ${payload.sub}::uuid LIMIT 1`;
    if (!accounts.length || accounts[0].moderationStatus === "disabled") return null;
    if (accounts[0].moderationStatus === "suspended") {
      const until = accounts[0].suspendedUntil ? new Date(accounts[0].suspendedUntil).getTime() : Number.POSITIVE_INFINITY;
      if (until > Date.now()) return null;
      await sql`UPDATE users SET moderation_status = 'active', suspended_until = NULL,
        moderation_note = NULL, moderated_at = NOW() WHERE id = ${payload.sub}::uuid AND moderation_status = 'suspended'`;
    }
    return { id: payload.sub, handle: payload.handle };
  } catch { return null; }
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
      const { payload } = await jwtVerify(token, secretKey(), { algorithms: ["HS256"] });
      if (typeof payload.jti === "string" && SESSION_ID_PATTERN.test(payload.jti)) sessionId = payload.jti;
    } catch {
      // An invalid or expired cookie still needs to be cleared locally.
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
