import test from "node:test";
import assert from "node:assert/strict";
import { SignJWT } from "jose";
import { consumeSocialSessionAssertion } from "../dist/authenticated-social-session.js";

const secret = "a".repeat(48);
const owner = "22222222-2222-4222-8222-222222222222";
const jti = "11111111-1111-4111-8111-111111111111";
const now = new Date("2026-12-06T00:00:00.000Z");

async function token(overrides = {}) {
  return new SignJWT({ scope: "agent-runtime", ...overrides })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer("uceno-social").setAudience("uceno-agent-runtime")
    .setSubject(owner).setJti(jti)
    .setIssuedAt(Math.floor(now.getTime() / 1000))
    .setExpirationTime(Math.floor(now.getTime() / 1000) + 45)
    .sign(new TextEncoder().encode(secret));
}

test("verified assertion is consumed before authenticated owner identity is returned", async () => {
  let consumedArgs;
  const replayStore = { async consume(...args) { consumedArgs = args; return true; } };
  const result = await consumeSocialSessionAssertion(await token(), secret, replayStore, now);
  assert.deepEqual(result, {
    authenticated: true, ownerUserId: owner, assertionId: jti,
    issuedAt: Math.floor(now.getTime() / 1000),
    expiresAt: Math.floor(now.getTime() / 1000) + 45,
  });
  assert.deepEqual(consumedArgs, [jti, owner, (Math.floor(now.getTime() / 1000) + 45) * 1000, now.getTime()]);
});

test("invalid assertions never reach replay storage", async () => {
  let calls = 0;
  const replayStore = { async consume() { calls += 1; return true; } };
  assert.equal(await consumeSocialSessionAssertion("invalid", secret, replayStore, now), null);
  assert.equal(calls, 0);
});

test("replayed assertions fail closed", async () => {
  const replayStore = { async consume() { return false; } };
  assert.equal(await consumeSocialSessionAssertion(await token(), secret, replayStore, now), null);
});

test("replay storage errors propagate and prevent authentication", async () => {
  const replayStore = { async consume() { throw new Error("replay_store_unavailable"); } };
  await assert.rejects(
    consumeSocialSessionAssertion(await token(), secret, replayStore, now),
    /replay_store_unavailable/,
  );
});
