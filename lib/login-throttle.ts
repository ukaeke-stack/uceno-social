import { createHmac } from "node:crypto";
import { getDb } from "@/lib/db";

const WINDOW_SECONDS = 900;
const MAX_ATTEMPTS = 10;
const BLOCK_SECONDS = 900;

function secret() {
  const value = process.env.SESSION_SECRET;
  if (!value || value.length < 32) throw new Error("SESSION_SECRET must be at least 32 characters");
  return value;
}

export function hashLoginIdentifier(identifier: string) {
  return createHmac("sha256", secret())
    .update("uceno-login-throttle:v1\\0")
    .update(identifier.trim().toLowerCase())
    .digest("hex");
}

export async function consumeLoginAttempt(identifier: string) {
  const hash = hashLoginIdentifier(identifier);
  const sql = getDb();
  const rows = await sql`
    INSERT INTO login_attempt_buckets (identifier_hash, window_started_at, attempts, updated_at)
    VALUES (${hash}, NOW(), 1, NOW())
    ON CONFLICT (identifier_hash) DO UPDATE SET
      window_started_at = CASE
        WHEN login_attempt_buckets.window_started_at < NOW() - make_interval(secs => ${WINDOW_SECONDS}) THEN NOW()
        ELSE login_attempt_buckets.window_started_at END,
      attempts = CASE
        WHEN login_attempt_buckets.window_started_at < NOW() - make_interval(secs => ${WINDOW_SECONDS}) THEN 1
        ELSE login_attempt_buckets.attempts + 1 END,
      blocked_until = CASE
        WHEN login_attempt_buckets.blocked_until > NOW() THEN login_attempt_buckets.blocked_until
        WHEN login_attempt_buckets.window_started_at < NOW() - make_interval(secs => ${WINDOW_SECONDS}) THEN NULL
        WHEN login_attempt_buckets.attempts + 1 >= ${MAX_ATTEMPTS} THEN NOW() + make_interval(secs => ${BLOCK_SECONDS})
        ELSE NULL END,
      updated_at = NOW()
    RETURNING attempts, blocked_until
  `;
  const blockedUntil = rows[0]?.blocked_until ? new Date(rows[0].blocked_until).getTime() : 0;
  const retryAfter = Math.max(0, Math.ceil((blockedUntil - Date.now()) / 1000));
  return { allowed: retryAfter === 0, retryAfter, attempts: Number(rows[0]?.attempts ?? 0) };
}

export async function clearLoginAttempts(identifier: string) {
  const hash = hashLoginIdentifier(identifier);
  const sql = getDb();
  await sql`DELETE FROM login_attempt_buckets WHERE identifier_hash = ${hash}`;
}
