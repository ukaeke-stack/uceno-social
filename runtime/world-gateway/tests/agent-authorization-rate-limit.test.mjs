import test from "node:test";
import assert from "node:assert/strict";
import { createSharedAgentAuthorizationRateLimiter } from "../dist/agent-authorization-rate-limit.js";

test("pseudonymizes peer addresses before calling the shared store", async () => {
  const hashes = [];
  const limiter = createSharedAgentAuthorizationRateLimiter({
    secret: "s".repeat(32),
    consume: async hash => { hashes.push(hash); return true; },
  });
  assert.equal(await limiter.allow("203.0.113.9"), true);
  assert.equal(hashes.length, 1);
  assert.match(hashes[0], /^[a-f0-9]{64}$/);
  assert.notEqual(hashes[0], "203.0.113.9");
});

test("propagates shared-store failures so the HTTP boundary can return 503", async () => {
  const limiter = createSharedAgentAuthorizationRateLimiter({
    secret: "s".repeat(32),
    consume: async () => { throw new Error("database_unavailable"); },
  });
  await assert.rejects(limiter.allow("203.0.113.9"), /database_unavailable/);
});

test("rejects invalid peer addresses and limiter configuration", async () => {
  assert.throws(() => createSharedAgentAuthorizationRateLimiter({
    secret: "short",
    consume: async () => true,
  }));
  const limiter = createSharedAgentAuthorizationRateLimiter({
    secret: "s".repeat(32),
    consume: async () => true,
  });
  assert.equal(await limiter.allow(""), false);
  assert.equal(await limiter.allow("x".repeat(257)), false);
});
