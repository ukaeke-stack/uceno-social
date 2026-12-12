import assert from "node:assert/strict";
import test from "node:test";
import { SignJWT } from "jose";
import { getSessionIdForRevocation, isSessionId } from "../lib/session-token.mjs";

const secret = new TextEncoder().encode("test-only-session-secret-with-32-bytes-minimum");
const sessionId = "7d8f9b2c-2c1a-4f64-9b3e-7d8f9b2c2c1a";

async function sign(jti, options = {}) {
  let jwt = new SignJWT({ handle: "test-user", ...(options.claims ?? {}) })
    .setProtectedHeader({ alg: options.algorithm ?? "HS256" })
    .setSubject("2d8f9b2c-2c1a-4f64-9b3e-7d8f9b2c2c1a")
    .setJti(jti)
    .setIssuedAt();
  if (options.expiration !== undefined) jwt = jwt.setExpirationTime(options.expiration);
  return jwt.sign(secret);
}

test("accepts a correctly signed session identifier", async () => {
  const token = await sign(sessionId, { expiration: "5m" });
  assert.equal(await getSessionIdForRevocation(token, secret), sessionId);
});

test("accepts a correctly signed expired token for logout revocation", async () => {
  const token = await sign(sessionId, { expiration: 1 });
  assert.equal(await getSessionIdForRevocation(token, secret), sessionId);
});

test("rejects a token with a modified signature", async () => {
  const token = await sign(sessionId, { expiration: "5m" });
  const tampered = token.slice(0, -1) + (token.endsWith("a") ? "b" : "a");
  assert.equal(await getSessionIdForRevocation(tampered, secret), null);
});

test("rejects tokens signed with an unexpected algorithm", async () => {
  const token = await sign(sessionId, { algorithm: "HS384", expiration: "5m" });
  assert.equal(await getSessionIdForRevocation(token, secret), null);
});

test("rejects malformed session identifiers", async () => {
  const token = await sign("not-a-uuid", { expiration: "5m" });
  assert.equal(await getSessionIdForRevocation(token, secret), null);
});

test("rejects malformed compact tokens", async () => {
  assert.equal(await getSessionIdForRevocation("not.a.jwt", secret), null);
});

test("validates UUID version and variant bits", () => {
  assert.equal(isSessionId(sessionId), true);
  assert.equal(isSessionId("00000000-0000-0000-0000-000000000000"), false);
  assert.equal(isSessionId(null), false);
});


import { DEFAULT_SESSION_RETENTION_DAYS, normalizeSessionRetentionDays } from "../lib/session-retention.mjs";

test("defaults session retention to 30 days", () => {
  assert.equal(normalizeSessionRetentionDays(), DEFAULT_SESSION_RETENTION_DAYS);
  assert.equal(normalizeSessionRetentionDays(), 30);
});

test("accepts bounded integer session retention", () => {
  assert.equal(normalizeSessionRetentionDays(1), 1);
  assert.equal(normalizeSessionRetentionDays(3650), 3650);
});

test("rejects unsafe session retention values", () => {
  for (const value of [0, -1, 3651, 1.5, "30", null, Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => normalizeSessionRetentionDays(value), RangeError);
  }
});
