import test from "node:test";
import assert from "node:assert/strict";
import { createSharedAgentAuthorizationConcurrencyLimiter } from "../dist/agent-authorization-concurrency.js";

test("acquires global and per-peer leases using pseudonymous scope keys", async () => {
  let acquired;
  let released;
  const limiter = createSharedAgentAuthorizationConcurrencyLimiter({
    secret: "s".repeat(32),
    acquireLease: async input => { acquired = input; return true; },
    renewLease: async () => true,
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
    secret: "s".repeat(32), acquireLease: async () => false,
    renewLease: async () => true, releaseLease: async () => {},
  });
  assert.equal(await limiter.acquire("203.0.113.9"), null);
});

test("propagates shared-store acquisition failures", async () => {
  const limiter = createSharedAgentAuthorizationConcurrencyLimiter({
    secret: "s".repeat(32), acquireLease: async () => { throw new Error("database_unavailable"); },
    renewLease: async () => true, releaseLease: async () => {},
  });
  await assert.rejects(limiter.acquire("203.0.113.9"), /database_unavailable/);
});

test("rejects invalid peer addresses and weak or unsafe timing configuration", async () => {
  const base = { secret: "s".repeat(32), acquireLease: async () => true,
    renewLease: async () => true, releaseLease: async () => {} };
  assert.throws(() => createSharedAgentAuthorizationConcurrencyLimiter({ ...base, secret: "short" }));
  assert.throws(() => createSharedAgentAuthorizationConcurrencyLimiter({ ...base, renewalIntervalMs: 2_000, leaseTtlMs: 2_000 }));
  const limiter = createSharedAgentAuthorizationConcurrencyLimiter(base);
  assert.equal(await limiter.acquire(""), null);
  assert.equal(await limiter.acquire("x".repeat(257)), null);
});

test("renews an active lease before its database expiry", async () => {
  let renewals = 0;
  const limiter = createSharedAgentAuthorizationConcurrencyLimiter({
    secret: "s".repeat(32), renewalIntervalMs: 1_000, leaseTtlMs: 5_000,
    acquireLease: async () => true,
    renewLease: async () => { renewals += 1; return true; },
    releaseLease: async () => {},
  });
  const release = await limiter.acquire("203.0.113.9");
  await new Promise(resolve => setTimeout(resolve, 1_100));
  assert.equal(renewals, 1);
  await release();
});

test("surfaces definitive lease loss to the authorization boundary", async () => {
  const limiter = createSharedAgentAuthorizationConcurrencyLimiter({
    secret: "s".repeat(32), renewalIntervalMs: 1_000, leaseTtlMs: 5_000,
    acquireLease: async () => true, renewLease: async () => false, releaseLease: async () => {},
  });
  const release = await limiter.acquire("203.0.113.9");
  const lost = await Promise.race([
    release.lost,
    new Promise((_, reject) => setTimeout(() => reject(new Error("lease_loss_not_reported")), 1_500)),
  ]);
  assert.equal(lost.message, "agent_authorization_lease_lost");
  await release();
});

test("fails closed after transient renewal failures consume the lease TTL", async () => {
  let renewals = 0;
  const limiter = createSharedAgentAuthorizationConcurrencyLimiter({
    secret: "s".repeat(32), renewalIntervalMs: 1_000, leaseTtlMs: 2_500,
    acquireLease: async () => true,
    renewLease: async () => { renewals += 1; throw new Error("database_unavailable"); },
    releaseLease: async () => {},
  });
  const release = await limiter.acquire("203.0.113.9");
  const lost = await Promise.race([
    release.lost,
    new Promise((_, reject) => setTimeout(() => reject(new Error("lease_loss_not_reported")), 3_500)),
  ]);
  assert.equal(lost.message, "agent_authorization_lease_lost");
  assert.ok(renewals >= 2);
  await release();
});
