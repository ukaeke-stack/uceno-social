import { createHmac, randomUUID } from "node:crypto";

export interface SharedAgentAuthorizationConcurrencyOptions {
  secret: string;
  /** Atomically acquires both global and per-peer slots for this lease. */
  acquireLease(input: {
    leaseId: string;
    peerKeyHash: string;
    globalKeyHash: string;
  }): Promise<boolean>;
  /** Releases every slot associated with the lease. */
  releaseLease(leaseId: string): Promise<void>;
}

/**
 * Distributed concurrency admission adapter. The backing store must atomically
 * reserve both the global and peer scopes. Lease identifiers are random and
 * raw peer addresses are represented only by keyed HMAC hashes.
 */
export function createSharedAgentAuthorizationConcurrencyLimiter(
  options: SharedAgentAuthorizationConcurrencyOptions,
) {
  if (typeof options.secret !== "string" || options.secret.length < 32 ||
      typeof options.acquireLease !== "function" ||
      typeof options.releaseLease !== "function") {
    throw new TypeError("A 32+ character secret and lease store functions are required.");
  }

  const digest = (value: string) => createHmac("sha256", options.secret)
    .update(value, "utf8").digest("hex");
  const globalKeyHash = digest("uceno-agent-authorization-global");

  return {
    async acquire(peerAddress: string): Promise<null | (() => Promise<void>)> {
      if (typeof peerAddress !== "string" || peerAddress.length === 0 || peerAddress.length > 256)
        return null;
      const peerKeyHash = digest(peerAddress);
      const leaseId = randomUUID();
      const acquired = await options.acquireLease({ leaseId, peerKeyHash, globalKeyHash });
      if (!acquired) return null;
      let released = false;
      return async () => {
        if (released) return;
        released = true;
        await options.releaseLease(leaseId);
      };
    },
  };
}
