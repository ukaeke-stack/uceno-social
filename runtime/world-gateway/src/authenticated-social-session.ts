import { verifySocialSessionAssertion, type VerifiedSocialSessionAssertion } from "./social-session-assertion.js";
import type { AgentSessionAssertionReplayStore } from "./agent-session-assertion-replay-postgres.js";

export interface AuthenticatedSocialAgentSession extends VerifiedSocialSessionAssertion {
  authenticated: true;
}

/**
 * Authenticate a server-to-server Social assertion and atomically consume its
 * JTI before returning the owner identity. Invalid/replayed assertions return
 * null; replay-store failures propagate so callers fail closed.
 */
export async function consumeSocialSessionAssertion(
  token: string,
  sessionSecret: string,
  replayStore: AgentSessionAssertionReplayStore,
  now: Date = new Date(),
): Promise<AuthenticatedSocialAgentSession | null> {
  const assertion = await verifySocialSessionAssertion(token, sessionSecret, now);
  if (!assertion) return null;

  const consumed = await replayStore.consume(
    assertion.assertionId,
    assertion.ownerUserId,
    assertion.expiresAt * 1000,
    now.getTime(),
  );
  if (!consumed) return null;
  return { ...assertion, authenticated: true };
}
