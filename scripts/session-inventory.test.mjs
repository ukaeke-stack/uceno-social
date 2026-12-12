import assert from "node:assert/strict";
import test from "node:test";
import { serializeSessionInventoryRow } from "../lib/session-inventory.mjs";

const base = {
  id: "session-1",
  createdAt: "2026-12-01T10:00:00.000Z",
  expiresAt: "2026-12-31T10:00:00.000Z",
  revokedAt: null,
  deviceLabel: "mobile_chrome",
  userAgent: "must never be returned",
  ipAddress: "203.0.113.10",
};

test("returns only the safe inventory fields and marks the current session", () => {
  const result = serializeSessionInventoryRow(base, "session-1", Date.parse("2026-12-07T00:00:00Z"));
  assert.deepEqual(result, {
    id: "session-1",
    createdAt: base.createdAt,
    expiresAt: base.expiresAt,
    revokedAt: null,
    device: "mobile_chrome",
    current: true,
    active: true,
  });
  assert.equal("userAgent" in result, false);
  assert.equal("ipAddress" in result, false);
});

test("marks revoked sessions inactive", () => {
  const result = serializeSessionInventoryRow({ ...base, revokedAt: "2026-12-06T10:00:00.000Z" }, "other", Date.now());
  assert.equal(result.active, false);
  assert.equal(result.revokedAt, "2026-12-06T10:00:00.000Z");
});

test("marks expired sessions inactive and unknown devices safely", () => {
  const result = serializeSessionInventoryRow({ ...base, expiresAt: "2026-12-01T00:00:00Z", deviceLabel: null }, null, Date.parse("2026-12-07T00:00:00Z"));
  assert.equal(result.active, false);
  assert.equal(result.device, "unknown");
  assert.equal(result.current, false);
});

test("fails closed for an invalid expiry timestamp", () => {
  const result = serializeSessionInventoryRow({ ...base, expiresAt: "not-a-date" }, "session-1");
  assert.equal(result.active, false);
});
