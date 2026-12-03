import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isWorldEventAccessAllowed } from "../../lib/world-event-access-policy.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const events = fs.readFileSync(path.join(root, "app/api/world-events/route.ts"), "utf8");
const attendance = fs.readFileSync(
  path.join(root, "app/api/world-events/[eventId]/attendance/route.ts"), "utf8"
);
const accessPolicy = fs.readFileSync(path.join(root, "lib/world-event-access-policy.mjs"), "utf8");

// Keep the database-backed visibility matrix tied to the production query shape.
assert.match(events, /LEFT JOIN virtual_world_memberships m[\s\S]*?m\.world_id = w\.id AND m\.user_id = \$\{userId\}::uuid/,
  "world access must resolve the requesting user's membership from PostgreSQL");
assert.match(events, /EXISTS \([\s\S]*?FROM user_blocks b[\s\S]*?b\.blocker_id = \$\{userId\}::uuid[\s\S]*?b\.blocked_id = w\.owner_user_id[\s\S]*?b\.blocker_id = w\.owner_user_id[\s\S]*?b\.blocked_id = \$\{userId\}::uuid/,
  "world access must reject blocks in either direction");

// Discovery and RSVP must call the same executable authorization policy.
assert.match(events, /isWorldEventAccessAllowed\(rows\[0\], userId\)/,
  "world discovery must use the shared access policy");
assert.match(attendance, /isWorldEventAccessAllowed\(event, session\.id\)/,
  "RSVP must use the same shared access policy");

// Exercise the policy itself, including private and unlisted owner/member cases.
for (const [name, world, userId, expected] of [
  ["public non-member", { status: "published", visibility: "public", membershipStatus: "none", blocked: false }, "actor", true],
  ["private non-member", { status: "published", visibility: "private", membershipStatus: "none", ownerUserId: "owner", blocked: false }, "actor", false],
  ["unlisted non-member", { status: "published", visibility: "unlisted", membershipStatus: "none", ownerUserId: "owner", blocked: false }, "actor", false],
  ["private active member", { status: "published", visibility: "private", membershipStatus: "active", ownerUserId: "owner", blocked: false }, "actor", true],
  ["unlisted active member", { status: "published", visibility: "unlisted", membershipStatus: "active", ownerUserId: "owner", blocked: false }, "actor", true],
  ["unlisted owner", { status: "published", visibility: "unlisted", membershipStatus: "none", ownerUserId: "actor", blocked: false }, "actor", true],
  ["banned public member", { status: "published", visibility: "public", membershipStatus: "banned", blocked: false }, "actor", false],
  ["suspended public member", { status: "published", visibility: "public", membershipStatus: "suspended", blocked: false }, "actor", false],
  ["mutually blocked public world", { status: "published", visibility: "public", membershipStatus: "none", blocked: true }, "actor", false],
  ["unpublished public world", { status: "draft", visibility: "public", membershipStatus: "none", blocked: false }, "actor", false]
]) {
  assert.equal(isWorldEventAccessAllowed(world, userId), expected, name);
}

// RSVP SQL aliases w.status as worldStatus, unlike the discovery query's status alias.
assert.equal(isWorldEventAccessAllowed({
  worldStatus: "published", visibility: "public", membershipStatus: "none",
  ownerUserId: "owner", blocked: false
}, "actor"), true, "RSVP-shaped rows must be evaluated as published worlds");
assert.equal(isWorldEventAccessAllowed({
  worldStatus: "published", visibility: "unlisted", membershipStatus: "none",
  ownerUserId: "owner", blocked: false
}, "actor"), false, "RSVP-shaped rows must still deny unlisted non-members");

assert.match(accessPolicy, /membershipStatus === "banned"/, "banned members must remain blocked");
assert.match(accessPolicy, /membershipStatus === "suspended"/, "suspended members must remain blocked");
for (const source of [events, attendance]) {
  assert.match(source, /blocked/, "mutual block checks must remain enforced");
}


// Spatial event admission is a separate gateway boundary; it must match the API.
const gateway = fs.readFileSync(path.join(root, "runtime/world-gateway/src/server.ts"), "utf8");
assert.match(gateway, /canJoinWorldEvent\(/,
  "the realtime gateway must delegate venue admission to the tested policy module");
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



// Database capacity enforcement serializes concurrent RSVPs per event.
const foundation = fs.readFileSync(
  path.join(root, "db/migrations/015_virtual_world_foundation.sql"), "utf8"
);
assert.match(foundation, /CREATE OR REPLACE FUNCTION enforce_virtual_event_capacity\(\)/,
  "event capacity must be enforced by a database trigger");
assert.match(foundation, /FROM virtual_world_events\s+WHERE id = NEW\.event_id\s+FOR UPDATE/,
  "capacity checks must lock the event row to serialize concurrent RSVPs");
assert.match(foundation, /attendance_status = 'going'\s+AND user_id <> NEW\.user_id/,
  "capacity must count only going attendees and exclude the attendee being updated");
assert.match(foundation, /IF NEW\.attendance_status <> 'going' THEN\s+RETURN NEW;/,
  "interested and cancelled RSVPs must not consume event capacity");
assert.match(foundation, /BEFORE INSERT OR UPDATE OF attendance_status/,
  "capacity enforcement must cover new RSVPs and status changes");

// Venue entry is a real server-authorized move, not just an RSVP acknowledgement.
assert.match(gateway, /e\.world_id = \$\{player\.worldId\}::uuid/,
  "event venue entry must stay inside the player's active world");
assert.match(gateway, /a\.attendance_status = 'going'/,
  "event venue entry must require a going RSVP");
assert.match(gateway, /canJoinWorldEvent\(/,
  "venue admission must use the shared tested gateway policy");
assert.match(gateway, /import \{ canJoinWorldEvent \} from "\.\/world-event-access-policy\.js"/,
  "the gateway must import the shared venue-admission policy");
assert.match(gateway, /ends > now && starts <= now \+ 30 \* 60 \* 1000/,
  "venue entry must enforce the event's open time window");
assert.match(gateway, /player\.x = destination\.x; player\.y = destination\.y; player\.z = destination\.z; player\.yaw = destination\.yaw/,
  "the gateway must move the player to the validated venue transform");
assert.match(gateway, /send\(socket, \{ type: "spatial_location_entered", contextType: "event"/,
  "successful venue movement must acknowledge the entered event context");

console.log("World-event visibility, capacity and venue-admission regression checks passed.");
