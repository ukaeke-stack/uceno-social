import test from "node:test";
import assert from "node:assert/strict";
import { SignJWT } from "jose";
import { verifySocialSessionAssertion } from "../dist/social-session-assertion.js";

const secret = "test-session-secret-with-at-least-32-characters";
const owner = "11111111-1111-4111-8111-111111111111";
const jti = "22222222-2222-4222-8222-222222222222";
const now = new Date("2026-12-05T12:00:00.000Z");
const epoch = Math.floor(now.getTime() / 1000);

async function assertion(overrides = {}, signingSecret = secret) {
  return new SignJWT({
    scope: "agent-runtime",
    ...overrides,
  }).setProtectedHeader({ alg: "HS256" })
    .setIssuer("uceno-social")
    .setAudience("uceno-agent-runtime")
    .setSubject(owner)
    .setJti(jti)
    .setIssuedAt(epoch)
    .setExpirationTime(epoch + 30)
    .sign(new TextEncoder().encode(signingSecret));
}

test("accepts a correctly scoped short-lived Social session assertion", async () => {
  const token = await assertion();
  assert.deepEqual(await verifySocialSessionAssertion(token, secret, now), {
    ownerUserId: owner, assertionId: jti, issuedAt: epoch, expiresAt: epoch + 30,
  });
});

test("rejects wrong signing secret, issuer, audience and scope", async () => {
  const token = await assertion();
  assert.equal(await verifySocialSessionAssertion(token, "different-secret-with-at-least-32-chars", now), null);
  assert.equal(await verifySocialSessionAssertion(token, secret.slice(0, 20), now), null);
  const wrongScope = await assertion({ scope: "world-gateway" });
  assert.equal(await verifySocialSessionAssertion(wrongScope, secret, now), null);
});

test("rejects malformed owner/assertion IDs and overlong assertion lifetime", async () => {
  const invalidOwner = await new SignJWT({ scope: "agent-runtime" })
    .setProtectedHeader({ alg: "HS256" }).setIssuer("uceno-social")
    .setAudience("uceno-agent-runtime").setSubject("not-a-uuid")
    .setJti(jti).setIssuedAt(epoch).setExpirationTime(epoch + 30)
    .sign(new TextEncoder().encode(secret));
  assert.equal(await verifySocialSessionAssertion(invalidOwner, secret, now), null);
  const longLived = await new SignJWT({ scope: "agent-runtime" })
    .setProtectedHeader({ alg: "HS256" }).setIssuer("uceno-social")
    .setAudience("uceno-agent-runtime").setSubject(owner)
    .setJti(jti).setIssuedAt(epoch).setExpirationTime(epoch + 61)
    .sign(new TextEncoder().encode(secret));
  assert.equal(await verifySocialSessionAssertion(longLived, secret, now), null);
});

test("rejects expired and future-issued assertions", async () => {
  const expired = await new SignJWT({ scope: "agent-runtime" })
    .setProtectedHeader({ alg: "HS256" }).setIssuer("uceno-social")
    .setAudience("uceno-agent-runtime").setSubject(owner)
    .setJti(jti).setIssuedAt(epoch - 90).setExpirationTime(epoch - 30)
    .sign(new TextEncoder().encode(secret));
  assert.equal(await verifySocialSessionAssertion(expired, secret, now), null);
  const future = await new SignJWT({ scope: "agent-runtime" })
    .setProtectedHeader({ alg: "HS256" }).setIssuer("uceno-social")
    .setAudience("uceno-agent-runtime").setSubject(owner)
    .setJti(jti).setIssuedAt(epoch + 20).setExpirationTime(epoch + 40)
    .sign(new TextEncoder().encode(secret));
  assert.equal(await verifySocialSessionAssertion(future, secret, now), null);
});

test("rejects absent, oversized and non-string tokens without throwing", async () => {
  assert.equal(await verifySocialSessionAssertion("", secret, now), null);
  assert.equal(await verifySocialSessionAssertion("x".repeat(8193), secret, now), null);
  assert.equal(await verifySocialSessionAssertion(null, secret, now), null);
});
