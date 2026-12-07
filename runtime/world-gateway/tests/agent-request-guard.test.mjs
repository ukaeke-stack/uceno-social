import test from "node:test";
import assert from "node:assert/strict";
import { createFixedWindowRateLimiter } from "../dist/agent-request-guard.js";

test("allows requests up to the per-key fixed-window limit", () => {
  const limiter = createFixedWindowRateLimiter({ maxRequests: 2, windowMs: 1000 });
  assert.equal(limiter.allow("10.0.0.1", 100), true);
  assert.equal(limiter.allow("10.0.0.1", 200), true);
  assert.equal(limiter.allow("10.0.0.1", 300), false);
  assert.equal(limiter.allow("10.0.0.2", 300), true);
});

test("resets expired buckets and bounds key cardinality", () => {
  const limiter = createFixedWindowRateLimiter({ maxRequests: 1, windowMs: 1000, maxKeys: 1 });
  assert.equal(limiter.allow("first", 100), true);
  assert.equal(limiter.allow("second", 200), false);
  assert.equal(limiter.allow("second", 1100), true);
});

test("rejects invalid keys, timestamps and limiter configuration", () => {
  assert.throws(() => createFixedWindowRateLimiter({ maxRequests: 0, windowMs: 1000 }));
  const limiter = createFixedWindowRateLimiter({ maxRequests: 2, windowMs: 1000 });
  assert.equal(limiter.allow("", 100), false);
  assert.equal(limiter.allow("x".repeat(257), 100), false);
  assert.equal(limiter.allow("valid", Number.NaN), false);
});
