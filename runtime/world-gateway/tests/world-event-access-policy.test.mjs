import assert from "node:assert/strict";
import test from "node:test";
import { canJoinWorldEvent } from "../dist/world-event-access-policy.js";

const NOW = 1_800_000_000_000;
const event = (overrides = {}) => ({
  eventStatus: "scheduled",
  worldStatus: "published",
  visibility: "public",
  membershipStatus: "none",
  worldOwnerId: "owner",
  userId: "visitor",
  blocked: false,
  attending: true,
  startsAt: NOW + 5 * 60 * 1000,
  endsAt: NOW + 60 * 60 * 1000,
  ...overrides
});

test("public event admits an attending visitor", () => {
  assert.equal(canJoinWorldEvent(event(), NOW), true);
});
test("private and unlisted events deny non-members", () => {
  assert.equal(canJoinWorldEvent(event({ visibility: "private" }), NOW), false);
  assert.equal(canJoinWorldEvent(event({ visibility: "unlisted" }), NOW), false);
});
test("active members and the owner can enter private and unlisted events", () => {
  assert.equal(canJoinWorldEvent(event({ visibility: "private", membershipStatus: "active" }), NOW), true);
  assert.equal(canJoinWorldEvent(event({ visibility: "unlisted", membershipStatus: "active" }), NOW), true);
  assert.equal(canJoinWorldEvent(event({ visibility: "private", userId: "owner" }), NOW), true);
});
test("blocked, banned, suspended and unpublished access is denied", () => {
  assert.equal(canJoinWorldEvent(event({ blocked: true }), NOW), false);
  assert.equal(canJoinWorldEvent(event({ membershipStatus: "banned" }), NOW), false);
  assert.equal(canJoinWorldEvent(event({ membershipStatus: "suspended" }), NOW), false);
  assert.equal(canJoinWorldEvent(event({ worldStatus: "draft" }), NOW), false);
});
test("RSVP, schedule and admission window are enforced", () => {
  assert.equal(canJoinWorldEvent(event({ attending: false }), NOW), false);
  assert.equal(canJoinWorldEvent(event({ eventStatus: "cancelled" }), NOW), false);
  assert.equal(canJoinWorldEvent(event({ startsAt: NOW + 31 * 60 * 1000 }), NOW), false);
  assert.equal(canJoinWorldEvent(event({ endsAt: NOW }), NOW), false);
  assert.equal(canJoinWorldEvent(event({ startsAt: Number.NaN }), NOW), false);
});
