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

console.log("World-event visibility regression checks passed.");
