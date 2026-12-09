import { createHmac, randomUUID } from "node:crypto";

export interface SharedAgentAuthorizationConcurrencyOptions {
  secret: string;
  /** Atomically acquires both global and per-peer slots for this lease. */
  acquireLease(input: {
    leaseId: string;
    peerKeyHash: string;
    globalKeyHash: string;
  }): Promise<boolean>;
  /** Extends every slot associated with a still-live lease. */
  renewLease(leaseId: string): Promise<boolean>;
  /** Releases every slot associated with the lease. */
  releaseLease(leaseId: string): Promise<void>;
  /** Lease expiry and renewal cadence; defaults to 120s and 30s. */
  leaseTtlMs?: number;
  renewalIntervalMs?: number;
}

/**
 * Distributed concurrency admission adapter. The backing store must atomically
 * reserve and renew both global and peer scopes. Lease identifiers are random
 * and raw peer addresses are represented only by keyed HMAC hashes.
 */
export function createSharedAgentAuthorizationConcurrencyLimiter(
  options: SharedAgentAuthorizationConcurrencyOptions,
) {
  const leaseTtlMs = options.leaseTtlMs ?? 120_000;
  const renewalIntervalMs = options.renewalIntervalMs ?? 30_000;
  if (typeof options.secret !== "string" || options.secret.length < 32 ||
      typeof options.acquireLease !== "function" ||
      typeof options.renewLease !== "function" ||
      typeof options.releaseLease !== "function" ||
      !Number.isSafeInteger(leaseTtlMs) || leaseTtlMs < 1_000 ||
      !Number.isSafeInteger(renewalIntervalMs) || renewalIntervalMs < 100 ||
      renewalIntervalMs >= leaseTtlMs) {
    throw new TypeError("A 32+ character secret, valid lease timings and lease store functions are required.");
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
      let renewalInFlight: Promise<void> | null = null;
      const renew = () => {
        if (released || renewalInFlight) return;
        renewalInFlight = options.renewLease(leaseId).then(renewed => {
          if (!renewed) throw new Error("agent_authorization_concurrency_lease_lost");
        }).catch(error => {
          // Keep retrying while the operation is alive. A failed renewal is
          // surfaced operationally; it must never be mistaken for a healthy lease.
          console.error("agent_authorization_concurrency_lease_renewal_failed", error);
        }).finally(() => { renewalInFlight = null; });
      };
      const renewalTimer = setInterval(renew, renewalIntervalMs);
      renewalTimer.unref?.();

      return async () => {
        if (released) return;
        released = true;
        clearInterval(renewalTimer);
        if (renewalInFlight) await renewalInFlight;
        await options.releaseLease(leaseId);
      };
    },
  };
}
