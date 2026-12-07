# Session revocation implementation and rollout

**Status:** Draft implementation; migration and application code are not deployed.

## Behavior

- Every newly issued uceno_session JWT contains a random UUID jti.
- The corresponding user_sessions row is inserted before the cookie is issued. A database insert failure therefore prevents login from returning an authenticated cookie.
- Every readSession() call verifies the JWT signature/expiry and then requires a matching, unexpired, non-revoked database row for the same user.
- Logout verifies the token signature and revokes its session row even when the JWT has expired; it does not use expired-token claims to authorize anything. Invalid or tampered tokens are never used to select a row for revocation.
- Logout clears the browser cookie in a finally block. If database revocation fails, the cookie is still cleared locally and the logout request surfaces the failure.
- revokeAllSessionsForUser(userId) provides a server-side primitive for future password reset, account recovery, suspicious-login response and administrator security actions.
- Existing moderation checks remain in place.

## Compatibility and rollout

**Existing sessions will be invalidated when this code is deployed.** Previously issued tokens have no jti and no corresponding registry row. The new verifier rejects them; users must sign in again. This is intentional rather than silently retaining an unrevocable compatibility path.

Migration numbering was reconciled against the active UCENO feature branches: the Virtual World branch already uses 015–039, avatar work uses 040–041, and agent authorization uses 040–045. The session registry therefore uses **046_user_sessions.sql** to avoid a migration-number collision.

Required order:
1. Review and approve migration 046 after the preceding shared migration history has been reconciled.
2. Apply migration 046 to the intended database using the established migration procedure.
3. Deploy the application code only after the table exists.
4. Verify a new login creates one row and sets a cookie containing a jti.
5. Verify authenticated requests succeed while the row is active.
6. Verify logout sets revoked_at and the same token is rejected on the next request.
7. Verify manually revoked and expired sessions are rejected; verify a different active session remains valid.
8. Verify disabled and currently suspended accounts remain blocked.
9. Confirm the expected one-time reauthentication impact with product/support before production rollout.

Do not deploy the code before the migration: session creation would fail closed and new sign-ins would return an error. Do not apply the migration to production without explicit authorization.

## Data and operational considerations

- Rows cascade-delete when their user is deleted.
- Revoked rows are retained for 30 days after revocation; expired, never-revoked rows are retained for 30 days after expiry. The retention helper accepts only integer values from 1 to 3,650 days.
- `pruneOldSessions()` deletes at most 1,000 eligible rows per invocation to bound lock duration and WAL growth. A trusted maintenance worker must call it repeatedly until it returns 0; no scheduler or worker is included yet. Never expose this cleanup function through a public request.
- Session inventory stores only a coarse device/browser category derived from the browser-provided User-Agent. The raw User-Agent is discarded and never written to the database. It does not collect IP addresses, location or a stable device fingerprint.
- The session UUID is not a bearer credential by itself; possession of the signed JWT remains required.
- The authenticated `/api/auth/sessions` endpoint lists up to 50 recent sessions for the current account and permits revoking another active session only when it belongs to that same account. The current session must use logout. A user-facing session-management screen is still outstanding.
- Login requests are throttled per normalized account identifier using a keyed HMAC digest (derived from `SESSION_SECRET`), not raw email/phone values. The current policy allows 9 attempts in a rolling 15-minute window and blocks further attempts for 15 minutes. Successful sign-in clears the bucket. This is account-targeted brute-force throttling, not a complete IP/global volumetric rate limiter; edge-level rate limiting remains required.
- Database availability is now part of session validation. If the database is unavailable, readSession() returns unauthenticated (fail closed).
- A request that passed validation immediately before a concurrent revocation may finish; revocation prevents subsequent validations, not already-authorized in-flight work.

## Login throttling

Migration `048_login_attempt_throttling.sql` creates the keyed-digest bucket table. The login handler consumes an atomic PostgreSQL upsert bucket before checking credentials and returns HTTP 429 with `Retry-After` when blocked. `SESSION_SECRET` must be configured and at least 32 characters; rotating it invalidates existing throttle digests (and also affects session JWT verification). The isolated PostgreSQL suite exercises concurrent bucket updates and verifies the block threshold without connecting to production.

## Migration integration blocker

The current PR branch contains migrations 001–014 and 046–048; migrations 015–045 are not present in this branch or the current `main` migration directory. Other feature branches have used overlapping migration numbers, so the earlier claim that the shared sequence was reconciled is not enough to authorize deployment. Do not apply migrations 046–048 until all required feature migrations are consolidated, renumbered if necessary, and tested as one ordered migration chain against a disposable database.

## Verification still required

- An isolated PostgreSQL integration suite now exercises the migration constraints/indexes, user-bound active lookup, revocation, revoke-all, expiry, user deletion cascade, moderation-state retrieval and 1,000-row retention batches. CI runs it against a disposable PostgreSQL 16 service; it does not connect to Neon or production. These tests validate database behavior, while the application-level `readSession()` and `clearSession()` paths still require an authenticated end-to-end test environment.
- A Node built-in regression suite tests the signed-token parsing used by logout: valid tokens, expired-but-signed tokens, tampered signatures, unexpected algorithms, malformed IDs and malformed compact tokens. `npm run build` runs this suite before Next.js builds.
- Full application CI passed on PR head `93837274a65f5c8e819fd3c71c1d19e82abe1fb4` (run 47888855353): `npm run build`, production-server startup, public-route checks and authentication-boundary smoke checks passed. Android shell job was skipped.
- A controlled production rollout only after approval; no production migration or deployment is included in this change.


## Session inventory and individual revocation

Migration 047 adds a constrained `device_label` category. Raw User-Agent values are parsed in memory and discarded. Apply migration 047 after 046 before deploying the inventory endpoint.

The authenticated `/api/auth/sessions` endpoint lists at most 50 recent sessions for the signed-in account. It returns a coarse device/browser category, timestamps, active/revoked state, and marks the current session. DELETE accepts a session UUID and revokes only an active session belonging to the authenticated account. It rejects attempts to revoke the current session; use the normal logout endpoint for that session. No IP addresses or location data are stored.

The endpoint is not production-ready until migration 047 is applied and the CI build plus PostgreSQL integration job pass on the latest PR head. The UI for session inventory remains a separate task.
