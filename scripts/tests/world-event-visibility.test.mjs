import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { canAccessWorldEvent } from "../../lib/world-event-access-policy.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const events = fs.readFileSync(path.join(root, "app/api/world-events/route.ts"), "utf8");
const attendance = fs.readFileSync(
  path.join(root, "app/api/world-events/[eventId]/attendance/route.ts"), "utf8"
);

// Exercise the exact pure policy used by both the event API and RSVP route.
const access = (overrides = {}) => canAccessWorldEvent({
  worldStatus: "published",
  visibility: "public",
  membershipStatus: "none",
  ownerUserId: "owner-1",
  userId: "visitor-1",
  blocked: false,
  ...overrides
});

assert.equal(access(), true, "public worlds allow visitors");
assert.equal(access({ visibility: "private" }), false, "private worlds deny visitors");
assert.equal(access({ visibility: "unlisted" }), false, "unlisted worlds deny visitors");
assert.equal(access({ visibility: "private", membershipStatus: "active" }), true,
  "active members can access private worlds");
assert.equal(access({ visibility: "unlisted", membershipStatus: "active" }), true,
  "active members can access unlisted worlds");
assert.equal(access({ visibility: "private", userId: "owner-1" }), true,
  "the owner can access private worlds");
assert.equal(access({ membershipStatus: "banned" }), false, "banned memberships are denied");
assert.equal(access({ membershipStatus: "suspended" }), false, "suspended memberships are denied");
assert.equal(access({ blocked: true }), false, "blocked relationships are denied");
assert.equal(access({ worldStatus: "draft" }), false, "unpublished worlds are denied");

for (const source of [events, attendance]) {
  assert.match(source, /canAccessWorldEvent/,
    "both event listing/creation and RSVP must call the shared policy");
}

// Spatial event admission is a separate gateway boundary; it must match the API.
const gateway = fs.readFileSync(path.join(root, "runtime/world-gateway/src/server.ts"), "utf8");
assert.match(gateway, /canJoinWorldEvent\(/,
  "the realtime gateway must delegate event admission to the tested policy module");
assert.match(gateway, /import \{ canJoinWorldEvent \} from "\.\/world-event-access-policy\.js"/,
  "the gateway must import the event admission policy");

assert.doesNotMatch(gateway,
  /event\.visibility !== "private" \|\| event\.membershipStatus === "active"/,
  "unlisted worlds must not pass spatial event admission");


const unityEvents = fs.readFileSync(
  path.join(root, "unity/UCENOVirtualWorld/Assets/UCENO/Scripts/WorldEventsClient.cs"), "utf8"
);
assert.match(unityEvents, /newEventCapacity = "100"/,
  "the Unity host form must expose a configurable event capacity");
assert.match(unityEvents, /capacity < 1 \|\| capacity > 5000/,
  "the Unity client must enforce the API capacity bounds before submission");
assert.match(unityEvents, /capacity = capacity,/,
  "the Unity client must submit the host-selected capacity instead of hardcoding 100");

console.log("World-event visibility regression checks passed.");
