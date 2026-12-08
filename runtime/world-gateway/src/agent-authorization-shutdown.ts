/**
 * Wait for gateway-owned work to drain within a hard shutdown budget.
 * On expiry, forceClose must terminate every remaining client/socket. The
 * caller must terminate the process rather than close shared resources while
 * abandoned handlers may still be using them.
 */
export async function drainGatewayWithDeadline(
  drain: () => Promise<void>,
  forceClose: () => void,
  timeoutMs = 30_000,
): Promise<boolean> {
  if (typeof drain !== "function" || typeof forceClose !== "function" ||
      !Number.isSafeInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 120_000) {
    throw new TypeError("Valid drain callbacks and a 100ms–120s shutdown deadline are required.");
  }

  const drainOutcome = Promise.resolve().then(drain).then(
    () => ({ kind: "drained" as const }),
    error => ({ kind: "failed" as const, error }),
  );
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<{ kind: "deadline" }>(resolve => {
    timer = setTimeout(() => resolve({ kind: "deadline" }), timeoutMs);
  });

  let outcome: Awaited<typeof drainOutcome> | { kind: "deadline" };
  try {
    outcome = await Promise.race([drainOutcome, deadline]);
  } finally {
    if (timer) clearTimeout(timer);
  }

  if (outcome.kind === "deadline") {
    try { forceClose(); } catch { /* process termination remains the final safety boundary */ }
    return false;
  }
  if (outcome.kind === "failed") throw outcome.error;
  return true;
}
