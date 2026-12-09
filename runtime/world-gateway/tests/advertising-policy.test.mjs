import test from "node:test";
import assert from "node:assert/strict";
import {
  AD_VIDEO_DURATION_LIMITS,
  buildFairAdRotation,
  isEmergencyBroadcastTargeted,
  resolveAudibleAdvertisement,
  validateAdVideoDuration
} from "../dist/advertising-policy.js";

const now = Date.parse("2026-12-09T12:00:00Z");
const entry = (id, advertiserId, frequencyWeight = 1, overrides = {}) => ({
  id, advertiserId, frequencyWeight,
  startsAt: now - 1000, endsAt: now + 60_000, maxPlaysPerHour: 12,
  campaignApproved: true, paymentVerified: true, creativeApproved: true, displayEnabled: true,
  ...overrides
});

test("video duration policy enforces all approved advertising tiers", () => {
  assert.deepEqual(AD_VIDEO_DURATION_LIMITS, {
    short_promo: 30, standard_product: 60, product_demo: 90,
    service_explanation: 90, premium_business: 120, exclusive_takeover: 180
  });
  assert.equal(validateAdVideoDuration("short_promo", 30).valid, true);
  assert.equal(validateAdVideoDuration("short_promo", 31).valid, false);
  assert.equal(validateAdVideoDuration("standard_product", 60).valid, true);
  assert.equal(validateAdVideoDuration("product_demo", 90).valid, true);
  assert.equal(validateAdVideoDuration("service_explanation", 91).valid, false);
  assert.equal(validateAdVideoDuration("premium_business", 120).valid, true);
  assert.equal(validateAdVideoDuration("exclusive_takeover", 180).valid, true);
  assert.equal(validateAdVideoDuration("exclusive_takeover", 181).valid, false);
  assert.equal(validateAdVideoDuration("exclusive_takeover", 50, 45).valid, false);
  assert.equal(validateAdVideoDuration("exclusive_takeover", 1.5).valid, false);
});

test("rotation excludes unapproved, unpaid, unmoderated, disabled and expired ads", () => {
  const playlist = buildFairAdRotation([
    entry("a", "advertiser-a"),
    entry("b", "advertiser-b"),
    entry("c", "advertiser-c", 1, { paymentVerified: false }),
    entry("d", "advertiser-d", 1, { campaignApproved: false }),
    entry("e", "advertiser-e", 1, { creativeApproved: false }),
    entry("f", "advertiser-f", 1, { displayEnabled: false }),
    entry("g", "advertiser-g", 1, { endsAt: now })
  ], now, 12);
  assert.ok(playlist.length > 0);
  assert.deepEqual(new Set(playlist.map(item => item.id)), new Set(["a", "b"]));
});

test("weighted rotation increases premium frequency without adjacent same-advertiser ads", () => {
  const playlist = buildFairAdRotation([
    entry("a", "clothing", 1),
    entry("b", "carpentry", 3),
    entry("c", "restaurant", 1)
  ], now, 50);
  const counts = playlist.reduce((result, item) => {
    result[item.id] = (result[item.id] ?? 0) + 1;
    return result;
  }, {});
  assert.ok(counts.b > counts.a);
  assert.ok(counts.b > counts.c);
  for (let index = 1; index < playlist.length; index += 1) {
    assert.notEqual(playlist[index - 1].advertiserId, playlist[index].advertiserId);
  }
  assert.deepEqual(buildFairAdRotation([entry("a", "a")], now, 3).map(item => item.id), ["a", "a", "a"]);
});

test("invalid rotation bounds and malformed inventory fail closed", () => {
  assert.deepEqual(buildFairAdRotation([entry("a", "a")], Number.NaN, 5), []);
  assert.deepEqual(buildFairAdRotation([entry("a", "a")], now, 501), []);
  assert.deepEqual(buildFairAdRotation([entry("a", "a", 11)], now, 5), []);
});

test("emergency broadcast targeting handles one, selected and all cities", () => {
  assert.equal(isEmergencyBroadcastTargeted({ scope: "one_city", cityIds: ["meridian"] }, "meridian"), true);
  assert.equal(isEmergencyBroadcastTargeted({ scope: "one_city", cityIds: ["meridian"] }, "nexus"), false);
  assert.equal(isEmergencyBroadcastTargeted({ scope: "selected_cities", cityIds: ["meridian", "nexus"] }, "nexus"), true);
  assert.equal(isEmergencyBroadcastTargeted({ scope: "all_cities", cityIds: [] }, "atlas"), true);
  assert.equal(isEmergencyBroadcastTargeted({ scope: "one_city", cityIds: ["meridian"], districtId: "central" }, "meridian", "north"), false);
  assert.equal(isEmergencyBroadcastTargeted({ scope: "one_city", cityIds: ["meridian"], districtId: "central" }, "meridian", "central"), true);
  assert.equal(isEmergencyBroadcastTargeted({ scope: "one_city", cityIds: ["meridian"], districtId: "*" }, "meridian", "north"), true);
});

test("advertisement audio is opt-in, visible-only and single-selection", () => {
  const visible = ["creative-a", "creative-b"];
  assert.equal(resolveAudibleAdvertisement({ requestedCreativeId: null, visibleCreativeIds: visible, userAllowsAdAudio: true }), null);
  assert.equal(resolveAudibleAdvertisement({ requestedCreativeId: "creative-a", visibleCreativeIds: visible, userAllowsAdAudio: false }), null);
  assert.equal(resolveAudibleAdvertisement({ requestedCreativeId: "creative-c", visibleCreativeIds: visible, userAllowsAdAudio: true }), null);
  assert.equal(resolveAudibleAdvertisement({ requestedCreativeId: "creative-b", visibleCreativeIds: visible, userAllowsAdAudio: true }), "creative-b");
});
