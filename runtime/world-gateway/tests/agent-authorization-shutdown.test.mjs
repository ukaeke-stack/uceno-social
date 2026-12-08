import test from "node:test";
import assert from "node:assert/strict";
import { drainGatewayWithDeadline } from "../dist/agent-authorization-shutdown.js";

test("completes a clean gateway drain without forcing sockets closed", async () => {
  let forced = 0;
  const drained = await drainGatewayWithDeadline(async () => {}, () => { forced += 1; }, 500);
  assert.equal(drained, true);
  assert.equal(forced, 0);
});

test("forces remaining sockets closed when the shutdown deadline expires", async () => {
  let forced = 0;
  const drained = await drainGatewayWithDeadline(
    () => new Promise(() => {}),
    () => { forced += 1; },
    100,
  );
  assert.equal(drained, false);
  assert.equal(forced, 1);
});

test("propagates drain failures instead of reporting a successful shutdown", async () => {
  await assert.rejects(
    drainGatewayWithDeadline(async () => { throw new Error("drain_failed"); }, () => {}, 500),
    /drain_failed/,
  );
});

test("rejects invalid shutdown deadlines", async () => {
  await assert.rejects(
    drainGatewayWithDeadline(async () => {}, () => {}, 99),
    /shutdown deadline/,
  );
});
