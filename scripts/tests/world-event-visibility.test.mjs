import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const events = fs.readFileSync(path.join(root, "app/api/world-events/route.ts"), "utf8");
const attendance = fs.readFileSync(
  path.join(root, "app/api/world-events/[eventId]/attendance/route.ts"), "utf8"
);

// Discovery, event listing and event creation share this access gate.
assert.match(events, /return world\.visibility === "public"\s*\|\|\s*world\.membershipStatus === "active"\s*\|\|\s*world\.ownerUserId === userId;/,
  "non-public worlds must require active membership or ownership");

// RSVP is a separate endpoint and must enforce the same visibility boundary.
assert.match(attendance,
  /event\.visibility !== "public" && event\.membershipStatus !== "active" && event\.ownerUserId !== session\.id/,
  "RSVP must reject non-public worlds for non-members and non-owners");

for (const source of [events, attendance]) {
  assert.match(source, /membershipStatus === "banned"/, "banned members must remain blocked");
  assert.match(source, /membershipStatus === "suspended"/, "suspended members must remain blocked");
  assert.match(source, /blocked/, "mutual block checks must remain enforced");
}


// Spatial event admission is a separate gateway boundary; it must match the API.
const gateway = fs.readFileSync(path.join(root, "runtime/world-gateway/src/server.ts"), "utf8");
assert.match(gateway,
  /event\.visibility === "public" \|\| event\.membershipStatus === "active" \|\|\s*event\.worldOwnerId === player\.id/,
  "the realtime gateway must deny private and unlisted worlds to non-members");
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
