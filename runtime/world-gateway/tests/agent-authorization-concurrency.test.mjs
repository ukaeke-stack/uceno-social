import test from "node:test";
import assert from "node:assert/strict";
import { createSharedAgentAuthorizationConcurrencyLimiter } from "../dist/agent-authorization-concurrency.js";

test("acquires global and per-peer leases using pseudonymous scope keys", async () => {
  let acquired;
  let released;
  const limiter = createSharedAgentAuthorizationConcurrencyLimiter({
    secret: "s".repeat(32),
    acquireLease: async input => { acquired = input; return true; },
    releaseLease: async leaseId => { released = leaseId; },
  });
  const release = await limiter.acquire("203.0.113.9");
  assert.equal(typeof release, "function");
  assert.match(acquired.leaseId, /^[0-9a-f-]{36}$/);
  assert.match(acquired.peerKeyHash, /^[a-f0-9]{64}$/);
  assert.match(acquired.globalKeyHash, /^[a-f0-9]{64}$/);
  assert.notEqual(acquired.peerKeyHash, "203.0.113.9");
  await release();
  await release();
  assert.equal(released, acquired.leaseId);
});

test("returns no lease when either shared concurrency scope is saturated", async () => {
  const limiter = createSharedAgentAuthorizationConcurrencyLimiter({
    secret: "s".repeat(32),
    acquireLease: async () => false,
    releaseLease: async () => {},
  });
  assert.equal(await limiter.acquire("203.0.113.9"), null);
});

test("propagates shared-store failures so the HTTP boundary fails closed", async () => {
  const limiter = createSharedAgentAuthorizationConcurrencyLimiter({
    secret: "s".repeat(32),
    acquireLease: async () => { throw new Error("database_unavailable"); },
    releaseLease: async () => {},
  });
  await assert.rejects(limiter.acquire("203.0.113.9"), /database_unavailable/);
});

test("rejects invalid peer addresses and weak configuration", async () => {
  assert.throws(() => createSharedAgentAuthorizationConcurrencyLimiter({
    secret: "short",
    acquireLease: async () => true,
    releaseLease: async () => {},
  }));
  const limiter = createSharedAgentAuthorizationConcurrencyLimiter({
    secret: "s".repeat(32),
    acquireLease: async () => true,
    releaseLease: async () => {},
  });
  assert.equal(await limiter.acquire(""), null);
  assert.equal(await limiter.acquire("x".repeat(257)), null);
});
