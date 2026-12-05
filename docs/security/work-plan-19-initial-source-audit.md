# Work Plan 19 — Initial Source Audit Findings

**Audit date:** 2026-12-05  
**Scope examined:** UCENO Social `main` source files listed below. This is a targeted source review, not a complete application or production audit.

## Confirmed observations

### AUTH-001 — Stateless seven-day session tokens are not individually revocable
- **Severity:** High
- **Evidence:** `lib/session.ts` signs an HS256 JWT with a seven-day expiry and no session identifier or server-side session record. `readSession()` verifies the signature and checks account moderation status, but does not check whether the particular token/session has been revoked. `clearSession()` only clears the browser cookie.
- **Impact:** If a session token is copied or stolen, logging out in the legitimate browser does not invalidate the copied token. It remains cryptographically valid until expiry, unless the signing secret is rotated or the account becomes disabled/suspended.
- **Remediation:** Introduce a database-backed session registry with unique session IDs, expiry and revocation timestamps; verify session status on every authenticated request; revoke the current session on logout; provide revoke-all-sessions for account recovery/security events.
- **Dependencies:** Reviewed additive database migration, session lifecycle tests and deployment ordering. Do not deploy code that expects a table before the migration is applied.

### AUTH-002 — Login handler has no application-level throttling
- **Severity:** Medium
- **Evidence:** `app/api/auth/login/route.ts` validates input and performs a bcrypt comparison, but the inspected handler contains no per-account, per-IP or per-device attempt throttle.
- **Impact:** Automated password guessing and credential-stuffing attempts may consume application/database resources. A provider-level edge limit may exist, but it was not verified in this source review.
- **Remediation:** Add shared, durable throttling at the edge or a database/Redis-backed service; use progressive delays and temporary limits, avoid permanent account lockout, and keep responses resistant to account enumeration. Confirm Render/edge provider coverage before relying on it.

### AUTH-003 — Registration performs schema DDL inside a public request handler
- **Severity:** Medium
- **Evidence:** `app/api/auth/register/route.ts` executes `ALTER TABLE users ADD COLUMN IF NOT EXISTS account_type ...` during registration before checking/inserting the account.
- **Impact:** A public registration request invokes schema-management work. This creates avoidable DDL/locking and database-privilege coupling in the request path and can amplify load during registration abuse.
- **Remediation:** Verify the live schema and migration history, then remove request-time DDL and manage the column exclusively through reviewed migrations. Do not remove this statement until production schema state is confirmed.

### CI-001 — Existing general CI did not include dedicated security analysis
- **Severity:** Medium
- **Evidence:** The inspected `.github/workflows/ci.yml` builds the app and runs smoke tests; it did not define CodeQL analysis or a dependency vulnerability audit.
- **Remediation:** Add the dedicated Work Plan 19 security workflow with CodeQL security-extended analysis and an npm production-dependency audit. Validate the workflow on a pull request and resolve findings rather than weakening thresholds.

## Controls not established by this audit

The following remain **unknown**, not assumed absent: Render WAF/DDoS configuration, Neon role grants and backup restoration, Cloudinary account restrictions, GitHub native secret scanning and branch rules, provider-level login throttling, production secret rotation, MFA availability, and production incident response.

## Verification limits

- Only selected source files and workflow definitions were inspected.
- No production credentials, databases, deployment settings or user data were accessed.
- No penetration test or destructive test was run.
- Findings require remediation, tests and retest evidence before closure.
