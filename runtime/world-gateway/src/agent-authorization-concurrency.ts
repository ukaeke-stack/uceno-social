import { createHmac, randomUUID } from "node:crypto";

export interface SharedAgentAuthorizationConcurrencyOptions {
  secret: string;
  /** Atomically acquires both global and per-peer slots for this lease. */
  acquireLease(input: {
    leaseId: string;
    peerKeyHash: string;
    globalKeyHash: string;
  }): Promise<boolean>;
  /** Extends both lease rows only while the existing lease is still live. */
  renewLease(leaseId: string): Promise<boolean>;
  /** Releases every slot associated with the lease. */
  releaseLease(leaseId: string): Promise<void>;
  /** How often to renew; defaults to 30 seconds and must be below the DB TTL. */
  renewalIntervalMs?: number;
}

export type AgentAuthorizationLeaseRelease = (() => Promise<void>) & {
  /** Resolves when the backing store confirms that the lease no longer exists. */
  lost: Promise<Error>;
};

const DEFAULT_RENEWAL_INTERVAL_MS = 30_000;
const MAX_RENEWAL_INTERVAL_MS = 60_000;

/**
 * Distributed concurrency admission adapter. The backing store must atomically
 * reserve and renew both global and peer scopes. Lease identifiers are random
 * and raw peer addresses are represented only by keyed HMAC hashes.
 */
export function createSharedAgentAuthorizationConcurrencyLimiter(
  options: SharedAgentAuthorizationConcurrencyOptions,
) {
  const renewalIntervalMs = options.renewalIntervalMs ?? DEFAULT_RENEWAL_INTERVAL_MS;
  if (typeof options.secret !== "string" || options.secret.length < 32 ||
      typeof options.acquireLease !== "function" ||
      typeof options.renewLease !== "function" ||
      typeof options.releaseLease !== "function" ||
      !Number.isSafeInteger(renewalIntervalMs) ||
      renewalIntervalMs < 1_000 || renewalIntervalMs > MAX_RENEWAL_INTERVAL_MS) {
    throw new TypeError("A 32+ character secret, lease store functions and valid renewal interval are required.");
  }

  const digest = (value: string) => createHmac("sha256", options.secret)
    .update(value, "utf8").digest("hex");
  const globalKeyHash = digest("uceno-agent-authorization-global");

  return {
    async acquire(peerAddress: string): Promise<null | AgentAuthorizationLeaseRelease> {
      if (typeof peerAddress !== "string" || peerAddress.length === 0 || peerAddress.length > 256)
        return null;
      const peerKeyHash = digest(peerAddress);
      const leaseId = randomUUID();
      const acquired = await options.acquireLease({ leaseId, peerKeyHash, globalKeyHash });
      if (!acquired) return null;

      let released = false;
      let leaseLost = false;
      let renewalInFlight: Promise<void> | undefined;
      let renewalTimer: ReturnType<typeof setInterval> | undefined;
      let resolveLost!: (error: Error) => void;
      const lost = new Promise<Error>(resolve => { resolveLost = resolve; });

      const renew = async () => {
        if (released || leaseLost || renewalInFlight) return;
        renewalInFlight = (async () => {
          try {
            const renewed = await options.renewLease(leaseId);
            if (!renewed && !released && !leaseLost) {
              leaseLost = true;
              if (renewalTimer) clearInterval(renewalTimer);
              resolveLost(new Error("agent_authorization_lease_lost"));
            }
          } catch {
            // A transient database error is retried on the next tick. The
            // bounded DB lease remains the crash-recovery backstop.
          } finally {
            renewalInFlight = undefined;
          }
        })();
        await renewalInFlight;
      };

      renewalTimer = setInterval(() => { void renew(); }, renewalIntervalMs);
      renewalTimer.unref();

      const release = (async () => {
        if (released) return;
        released = true;
        if (renewalTimer) clearInterval(renewalTimer);
        if (renewalInFlight) await renewalInFlight;
        await options.releaseLease(leaseId);
      }) as AgentAuthorizationLeaseRelease;
      release.lost = lost;
      return release;
    },
  };
}
