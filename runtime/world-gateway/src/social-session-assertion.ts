import { jwtVerify } from "jose";

const ISSUER = "uceno-social";
const AUDIENCE = "uceno-agent-runtime";
const MAX_ASSERTION_AGE_SECONDS = 60;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export interface VerifiedSocialSessionAssertion {
  ownerUserId: string;
  assertionId: string;
  issuedAt: number;
  expiresAt: number;
}

/**
 * Verify a short-lived assertion minted only by the UCENO Social backend
 * after readSession() has validated the user's cookie and account status.
 *
 * This deliberately does not accept the browser's uceno_session cookie or
 * Unity WORLD_TOKEN_SECRET tokens. It is a narrow server-to-server identity
 * bridge, not a replacement for social-session validation.
 */
export async function verifySocialSessionAssertion(
  token: string,
  sessionSecret: string,
  now: Date = new Date(),
): Promise<VerifiedSocialSessionAssertion | null> {
  if (typeof token !== "string" || token.length < 20 || token.length > 8192 ||
      typeof sessionSecret !== "string" || sessionSecret.length < 32 ||
      !(now instanceof Date) || !Number.isFinite(now.getTime())) return null;

  try {
    const key = new TextEncoder().encode(sessionSecret);
    const { payload, protectedHeader } = await jwtVerify(token, key, {
      algorithms: ["HS256"],
      issuer: ISSUER,
      audience: AUDIENCE,
      currentDate: now,
      clockTolerance: 0,
      maxTokenAge: `${MAX_ASSERTION_AGE_SECONDS}s`,
    });

    const issuedAt = payload.iat;
    const expiresAt = payload.exp;
    if (protectedHeader.alg !== "HS256" ||
        payload.scope !== "agent-runtime" ||
        typeof payload.sub !== "string" || !UUID.test(payload.sub) ||
        typeof payload.jti !== "string" || !UUID.test(payload.jti) ||
        typeof issuedAt !== "number" || typeof expiresAt !== "number" ||
        expiresAt <= issuedAt ||
        expiresAt - issuedAt > MAX_ASSERTION_AGE_SECONDS ||
        issuedAt > Math.floor(now.getTime() / 1000) + 5) return null;

    return {
      ownerUserId: payload.sub,
      assertionId: payload.jti,
      issuedAt,
      expiresAt,
    };
  } catch {
    return null;
  }
}
