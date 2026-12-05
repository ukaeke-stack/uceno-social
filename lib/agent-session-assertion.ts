import "server-only";

import { randomUUID } from "node:crypto";
import { SignJWT } from "jose";
import { readSession } from "@/lib/session";

const ISSUER = "uceno-social";
const AUDIENCE = "uceno-agent-runtime";
const ASSERTION_LIFETIME_SECONDS = 45;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Mint a narrowly scoped assertion for trusted server-to-server agent routing.
 * The Social cookie is validated by readSession() before any assertion is signed.
 * Never return this token to browser code or embed it in a Unity client.
 */
export async function createAgentRuntimeSessionAssertion(): Promise<string | null> {
  const session = await readSession();
  if (!session || !UUID.test(session.id)) return null;

  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("SESSION_SECRET must be at least 32 characters");
  }

  return new SignJWT({ scope: "agent-runtime" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuer(ISSUER)
    .setAudience(AUDIENCE)
    .setSubject(session.id)
    .setJti(randomUUID())
    .setIssuedAt()
    .setExpirationTime(`${ASSERTION_LIFETIME_SECONDS}s`)
    .sign(new TextEncoder().encode(secret));
}
