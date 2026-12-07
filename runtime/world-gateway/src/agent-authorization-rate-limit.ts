import { createHmac } from "node:crypto";

export interface SharedAgentAuthorizationRateLimiterOptions {
  /** Secret used to pseudonymize network peer addresses before persistence. */
  secret: string;
  /** Atomically consumes one request from the shared store for this peer key. */
  consume(peerKeyHash: string): Promise<boolean>;
}

/**
 * Shared-store rate-limit adapter. Raw network addresses never leave process
 * memory; only a keyed HMAC is passed to the persistence adapter. Store errors
 * fail closed so a database outage cannot silently disable admission control.
 */
export function createSharedAgentAuthorizationRateLimiter(
  options: SharedAgentAuthorizationRateLimiterOptions,
) {
  if (typeof options.secret !== "string" || options.secret.length < 32 ||
      typeof options.consume !== "function") {
    throw new TypeError("A 32+ character secret and shared consume function are required.");
  }

  return {
    async allow(peerAddress: string): Promise<boolean> {
      if (typeof peerAddress !== "string" || peerAddress.length === 0 || peerAddress.length > 256)
        return false;
      const peerKeyHash = createHmac("sha256", options.secret)
        .update(peerAddress, "utf8")
        .digest("hex");
      // Propagate shared-store failures so the HTTP boundary returns 503,
      // rather than incorrectly reporting a client-side 429.
      return await options.consume(peerKeyHash) === true;
    },
  };
}
