export type AdvertisingCategory =
  | "short_promo"
  | "standard_product"
  | "product_demo"
  | "service_explanation"
  | "premium_business"
  | "exclusive_takeover";

export const AD_VIDEO_DURATION_LIMITS: Readonly<Record<AdvertisingCategory, number>> = {
  short_promo: 30,
  standard_product: 60,
  product_demo: 90,
  service_explanation: 90,
  premium_business: 120,
  exclusive_takeover: 180,
};

export type AdRotationEntry = {
  id: string;
  advertiserId: string;
  frequencyWeight: number;
  startsAt: number;
  endsAt: number;
  maxPlaysPerHour: number;
  campaignApproved: boolean;
  paymentVerified: boolean;
  creativeApproved: boolean;
  displayEnabled: boolean;
};

export function validateAdVideoDuration(
  category: AdvertisingCategory,
  durationSeconds: number,
  displayMaximumSeconds = 180
): { valid: true; maximumSeconds: number } | { valid: false; maximumSeconds: number; reason: string } {
  const categoryMaximum = AD_VIDEO_DURATION_LIMITS[category];
  if (!Number.isFinite(durationSeconds) || !Number.isInteger(durationSeconds) || durationSeconds < 1) {
    return { valid: false, maximumSeconds: categoryMaximum, reason: "duration_must_be_a_positive_integer" };
  }
  if (!Number.isInteger(displayMaximumSeconds) || displayMaximumSeconds < 1 || displayMaximumSeconds > 180) {
    return { valid: false, maximumSeconds: categoryMaximum, reason: "invalid_display_duration_limit" };
  }
  const maximumSeconds = Math.min(categoryMaximum, displayMaximumSeconds);
  if (durationSeconds > maximumSeconds) {
    return { valid: false, maximumSeconds, reason: "duration_exceeds_category_or_display_limit" };
  }
  return { valid: true, maximumSeconds };
}

function eligibleForRotation(entry: AdRotationEntry, now: number): boolean {
  return Boolean(entry.id && entry.advertiserId) &&
    Number.isFinite(entry.startsAt) && Number.isFinite(entry.endsAt) &&
    Number.isInteger(entry.frequencyWeight) && entry.frequencyWeight >= 1 && entry.frequencyWeight <= 10 &&
    Number.isInteger(entry.maxPlaysPerHour) && entry.maxPlaysPerHour >= 1 && entry.maxPlaysPerHour <= 120 &&
    entry.startsAt <= now && entry.endsAt > now &&
    entry.campaignApproved && entry.paymentVerified && entry.creativeApproved && entry.displayEnabled;
}

/**
 * Build a deterministic smooth-weighted playlist. Weight controls relative
 * appearance frequency; the advertiser anti-streak rule avoids adjacent ads
 * from the same advertiser whenever another advertiser is eligible.
 * Runtime impression caps are still enforced by the serving service.
 */
export function buildFairAdRotation<T extends AdRotationEntry>(
  entries: readonly T[],
  now: number,
  maxItems = 24
): T[] {
  if (!Number.isFinite(now) || !Number.isInteger(maxItems) || maxItems < 0 || maxItems > 500) return [];
  const eligible = entries
    .filter(entry => eligibleForRotation(entry, now))
    .slice()
    .sort((a, b) => a.id.localeCompare(b.id));
  if (!eligible.length || maxItems === 0) return [];

  const currentWeight = new Map(eligible.map(entry => [entry.id, 0]));
  const totalWeight = eligible.reduce((sum, entry) => sum + entry.frequencyWeight, 0);
  const result: T[] = [];
  let lastAdvertiser: string | null = null;

  for (let index = 0; index < maxItems; index += 1) {
    for (const entry of eligible) {
      currentWeight.set(entry.id, (currentWeight.get(entry.id) ?? 0) + entry.frequencyWeight);
    }
    const ranked = eligible
      .filter(entry => entry.advertiserId !== lastAdvertiser)
      .sort((a, b) =>
        (currentWeight.get(b.id) ?? 0) - (currentWeight.get(a.id) ?? 0) ||
        a.id.localeCompare(b.id)
      );
    const fallback = eligible.slice().sort((a, b) =>
      (currentWeight.get(b.id) ?? 0) - (currentWeight.get(a.id) ?? 0) ||
      a.id.localeCompare(b.id)
    )[0];
    const selected = ranked[0] ?? fallback;
    if (!selected) break;
    currentWeight.set(selected.id, (currentWeight.get(selected.id) ?? 0) - totalWeight);
    result.push(selected);
    lastAdvertiser = selected.advertiserId;
  }
  return result;
}

export type EmergencyBroadcastTarget = {
  scope: "one_city" | "selected_cities" | "all_cities";
  cityIds: readonly string[];
  districtId?: string | null;
};

export function isEmergencyBroadcastTargeted(
  target: EmergencyBroadcastTarget,
  cityId: string,
  districtId?: string | null
): boolean {
  if (!cityId) return false;
  if (target.scope === "all_cities") return true;
  if (target.scope !== "one_city" && target.scope !== "selected_cities") return false;
  if (!target.cityIds.includes(cityId)) return false;
  if (!target.districtId || target.districtId === "*") return true;
  return Boolean(districtId && districtId === target.districtId);
}

/**
 * Ads always begin muted. Audio can be enabled only after an explicit user
 * action on an ad that is currently visible. Returning one ID enforces a
 * single audible ad per user at a time.
 */
export function resolveAudibleAdvertisement(input: {
  requestedCreativeId: string | null;
  visibleCreativeIds: readonly string[];
  userAllowsAdAudio: boolean;
}): string | null {
  if (!input.userAllowsAdAudio || !input.requestedCreativeId) return null;
  return input.visibleCreativeIds.includes(input.requestedCreativeId)
    ? input.requestedCreativeId
    : null;
}
