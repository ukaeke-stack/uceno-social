import { compactVerify } from "jose";

const SESSION_ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function isSessionId(value) {
  return typeof value === "string" && SESSION_ID_PATTERN.test(value);
}

// Logout needs to revoke a signed token even after exp. This helper verifies
// only the signature and HS256 algorithm; it never authorizes a request.
export async function getSessionIdForRevocation(token, key) {
  try {
    const { payload } = await compactVerify(token, key, { algorithms: ["HS256"] });
    const claims = JSON.parse(new TextDecoder().decode(payload));
    return isSessionId(claims?.jti) ? claims.jti : null;
  } catch {
    return null;
  }
}
