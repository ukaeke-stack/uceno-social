export interface FixedWindowRateLimiterOptions {
  maxRequests: number;
  windowMs: number;
  maxKeys?: number;
}

/**
 * Process-local admission control for internal endpoints.
 * Keys must come from a trusted transport attribute (for HTTP, socket.remoteAddress),
 * never from X-Forwarded-For or a client-supplied body field.
 * This is defense in depth, not a distributed quota or billing limit.
 */
export function createFixedWindowRateLimiter(options: FixedWindowRateLimiterOptions) {
  const maxKeys = options.maxKeys ?? 4096;
  if (!Number.isSafeInteger(options.maxRequests) || options.maxRequests < 1 ||
      !Number.isSafeInteger(options.windowMs) || options.windowMs < 1 ||
      !Number.isSafeInteger(maxKeys) || maxKeys < 1) {
    throw new TypeError("Rate limiter limits must be positive safe integers.");
  }

  const buckets = new Map<string, { startedAt: number; count: number }>();

  return {
    allow(key: string, now = Date.now()): boolean {
      if (typeof key !== "string" || key.length === 0 || key.length > 256 ||
          !Number.isFinite(now) || now < 0) return false;

      for (const [existingKey, bucket] of buckets) {
        if (now - bucket.startedAt >= options.windowMs || now < bucket.startedAt)
          buckets.delete(existingKey);
      }

      const current = buckets.get(key);
      if (current) {
        if (now - current.startedAt >= options.windowMs || now < current.startedAt) {
          buckets.set(key, { startedAt: now, count: 1 });
          return true;
        }
        if (current.count >= options.maxRequests) return false;
        current.count += 1;
        return true;
      }

      if (buckets.size >= maxKeys) return false;
      buckets.set(key, { startedAt: now, count: 1 });
      return true;
    },
  };
}
