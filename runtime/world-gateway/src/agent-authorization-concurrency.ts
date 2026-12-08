import { createHmac, randomUUID } from "node:crypto";

export interface SharedAgentAuthorizationConcurrencyOptions {
  secret: string;
  /** Atomically acquires both global and per-peer slots for this lease. */
  acquireLease(input: { leaseId: string; peerKeyHash: string; globalKeyHash: string }): Promise<boolean>;
  /** Extends both lease rows only while the existing lease is still live. */
  renewLease(leaseId: string): Promise<boolean>;
  /** Releases every slot associated with the lease. */
  releaseLease(leaseId: string): Promise<void>;
  /** How often to renew; defaults to 30 seconds. */
  renewalIntervalMs?: number;
  /** Must match the backing store TTL; defaults to 120 seconds. */
  leaseTtlMs?: number;
}

export type AgentAuthorizationLeaseRelease = (() => Promise<void>) & { lost: Promise<Error> };

const DEFAULT_RENEWAL_INTERVAL_MS = 30_000;
const DEFAULT_LEASE_TTL_MS = 120_000;
const MAX_RENEWAL_INTERVAL_MS = 60_000;
const MAX_LEASE_TTL_MS = 10 * 60_000;

export function createSharedAgentAuthorizationConcurrencyLimiter(
  options: SharedAgentAuthorizationConcurrencyOptions,
) {
  const renewalIntervalMs = options.renewalIntervalMs ?? DEFAULT_RENEWAL_INTERVAL_MS;
  const leaseTtlMs = options.leaseTtlMs ?? DEFAULT_LEASE_TTL_MS;
  if (typeof options.secret !== "string" || options.secret.length < 32 ||
      typeof options.acquireLease !== "function" ||
      typeof options.renewLease !== "function" ||
      typeof options.releaseLease !== "function" ||
      !Number.isSafeInteger(renewalIntervalMs) || renewalIntervalMs < 1_000 ||
      renewalIntervalMs > MAX_RENEWAL_INTERVAL_MS ||
      !Number.isSafeInteger(leaseTtlMs) || leaseTtlMs < 2_000 ||
      leaseTtlMs > MAX_LEASE_TTL_MS || renewalIntervalMs >= leaseTtlMs) {
    throw new TypeError("A 32+ character secret, lease store functions and valid lease timing are required.");
  }

  const digest = (value: string) => createHmac("sha256", options.secret).update(value, "utf8").digest("hex");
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
      let lastConfirmedAt = Date.now();
      let resolveLost!: (error: Error) => void;
      const lost = new Promise<Error>(resolve => { resolveLost = resolve; });

      const markLost = () => {
        if (released || leaseLost) return;
        leaseLost = true;
        if (renewalTimer) clearInterval(renewalTimer);
        resolveLost(new Error("agent_authorization_lease_lost"));
      };

      const renew = async () => {
        if (released || leaseLost || renewalInFlight) return;
        renewalInFlight = (async () => {
          try {
            const renewed = await options.renewLease(leaseId);
            if (!renewed) {
              markLost();
              return;
            }
            lastConfirmedAt = Date.now();
          } catch {
            // A failed heartbeat makes ownership uncertain. Never continue
            // admission beyond one full TTL from the last confirmed renewal.
            if (Date.now() - lastConfirmedAt >= leaseTtlMs) markLost();
          } finally {
            renewalInFlight = undefined;
          }
        })();
        await renewalInFlight;
      };

      renewalTimer = setInterval(() => {
        if (Date.now() - lastConfirmedAt >= leaseTtlMs) markLost();
        else void renew();
      }, Math.min(renewalIntervalMs, Math.max(1_000, Math.floor(leaseTtlMs / 4))));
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
