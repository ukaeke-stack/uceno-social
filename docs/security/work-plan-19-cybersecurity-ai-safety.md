# Work Plan 19 — UCENO Cybersecurity and AI Safety

**Status:** IN PROGRESS — baseline audit and threat-model definition  
**Owner:** UCENO engineering  
**Scope:** UCENO Social, shared backend/API services, AI services and UCENO Virtual World  
**Release policy:** Security approval is a release gate; documentation or passing source tests alone do not certify the platform secure.

## Purpose

Establish and verify a defence-in-depth security programme for account identity, APIs, data, infrastructure, AI agents, user-generated content, multiplayer worlds and virtual-value systems. This plan is a dedicated cross-cutting security workstream. It complements (and must not duplicate or bypass) Work Plan 5 (Trust and Safety), Work Plan 7 (Intelligence Engine), Work Plan 8 (Humanoid AI), and Work Plan 18 (Security/Reliability/Final Release).

## Operating rules

- Verify the current repository head, open PR dependencies, deployed configuration and database state before changing implementation.
- Distinguish **implemented in source**, **covered by automated tests**, **deployed/configured**, and **verified in production**. Never treat these as equivalent.
- Enforce authorization server-side and deny by default. UI checks and AI refusals are not security boundaries.
- Do not commit secrets, real credentials, personal data, production dumps or exploit payloads.
- Use additive, reviewed migrations; do not apply production migrations or change production secrets as part of this plan without explicit authorization.
- Use safe, non-destructive tests in owned environments. Do not run denial-of-service tests against production.
- Keep PRs small, independently reviewable and stacked only when dependencies require it. Do not merge solely because GitHub reports mergeable.
- No security claim is complete without evidence, scope, test result and known limitations.

## Workstreams and acceptance criteria

### 1. Baseline audit and threat model — CURRENT
- Inventory authentication/session handling, password storage, recovery, MFA capability, device/session revocation and administrator access.
- Inventory every API route and classify authentication, authorization, input validation, rate limits, data exposure and audit coverage.
- Review PostgreSQL roles, grants, row-level/ownership policies, migrations, backup/restore procedures and secret handling.
- Review Cloudinary upload signing, file type/size validation, access policy and deletion behavior.
- Review GitHub branch protections, Actions permissions, dependency scanning, secret scanning and deployment credentials.
- Map Render, Neon, Cloudinary, Firebase/LiveKit and AI-provider trust boundaries without copying secrets into the audit.
- Build threat models for account takeover, IDOR/BOLA, privilege escalation, SQL injection, XSS/CSRF, SSRF, credential leakage, malicious uploads, spam/bots, DDoS, data exfiltration and supply-chain compromise.
- Produce an evidence-backed findings register with severity, affected component, reproducibility, owner, remediation and retest status.

**Acceptance:** every in-scope component has an evidence-backed inventory; unknowns are explicitly marked; critical/high findings have owners and remediation plans; no claim of production security is made without deployment evidence.

### 2. Identity, session and administrator security
- Add or verify optional MFA with secure recovery and anti-enumeration behavior.
- Add session inventory, revocation, rotation and suspicious-login notifications.
- Apply login, registration, recovery and verification throttles with progressive abuse controls.
- Enforce least-privilege administrator roles, strong re-authentication for sensitive actions and immutable audit events.
- Test account enumeration, credential stuffing resistance, session fixation, token replay and privilege escalation.

### 3. API and application security
- Maintain a route-level authorization matrix and test ownership checks on every object operation.
- Apply schema validation, payload limits, output encoding, CSRF controls where cookie-authenticated browser requests require them, and safe CORS policy.
- Add per-account/IP/device rate limits and abuse detection that do not rely solely on IP addresses.
- Review SSRF, file upload, webhook signature/replay, pagination and mass-assignment risks.
- Add automated SAST, dependency and secret scanning; pin and review high-risk build actions and dependencies.

### 4. Data and infrastructure protection
- Verify TLS in transit, encryption at rest, key/secret rotation and least-privilege service credentials.
- Separate development/test/production credentials and access.
- Verify database role boundaries, backup retention, restore drills, deletion/export behavior and audit retention.
- Configure edge/WAF and DDoS protections at the hosting/provider layer; document provider coverage and gaps.
- Define incident response, containment, evidence preservation, notification and recovery procedures.

### 5. AI agent and model security
- Treat model output, retrieved content, user prompts, tool results and external documents as untrusted input.
- Enforce authorization in backend tools and data services, not in prompts.
- Give each agent narrowly scoped, short-lived permissions; isolate tenant/user memory and retrieval.
- Require explicit server-side policy checks and user confirmation for consequential actions, payments, account changes and external communications.
- Prevent secrets and cross-user data from entering model context; redact logs and telemetry.
- Add prompt-injection, indirect prompt-injection, tool-confusion, data-exfiltration, memory-poisoning and unauthorized-action tests.
- Record tool calls and decisions with privacy-aware audit events; provide kill switches and provider isolation.

**Dependency:** Work Plan 7's identity, grant persistence, audit and consent foundations must be reviewed and integrated. Existing PRs #75–#83 are not assumed complete or production-ready.

### 6. Virtual World and virtual-value security
- Authorize world entry, private-home access, avatar ownership, inventory, marketplace and moderation operations on the server.
- Make multiplayer movement/state validation authoritative; detect replay, forged events, speed/teleport abuse and instance impersonation.
- Protect earned/purchased balances and rewards with append-only ledgers, atomic transactions, idempotency and reconciliation.
- Keep payment-provider verification, seller settlement, refunds and escrow behind independent release gates.
- Validate remote content manifests, hashes, signatures, provenance and version rollback policy before loading Addressables or user-created content.
- Test voice/session access controls, private-room isolation and moderation evidence handling.

### 7. Verification, response and release gate
- Run dependency/SAST/secret scans and focused unit/integration tests on every relevant PR.
- Conduct authorized penetration testing against a defined staging scope before public launch and after material security changes.
- Retest every fixed finding and retain sanitized evidence.
- Exercise backup restoration and incident-response tabletop scenarios.
- Block release on unresolved critical/high vulnerabilities, exposed secrets, cross-user data access, privilege escalation, unauthorized AI actions, financial/reward integrity failures or untested recovery.

## Initial audit snapshot (2026-12-05)

This snapshot is deliberately conservative and is not a complete audit.

| Area | Evidence available at plan start | Status |
|---|---|---|
| Social session authentication | Existing application history records session-secret configuration and login fixes; current route-by-route review still required | Partial / verify |
| AI session assertion boundary | Draft PR #83 adds a verifier with strict issuer/audience/scope and short lifetime checks; issuer, replay/JTI persistence and deployment integration are explicitly absent from that PR | In progress / not production-certified |
| AI authorization and consent | Work Plan 7 has separate grant, audit, consent and runtime PRs (#75–#83); current-head integration and test evidence must be rechecked | In progress |
| Trust and Safety | Moderation and user-safety foundations exist in repository history; abuse prevention is not equivalent to infrastructure security | Partial |
| Database security | Neon is the production database provider; effective roles, grants, backups, restore and production policies have not been verified in this workstream | Unknown |
| Hosting / edge protection | Render is used for backend hosting; deployed WAF/DDoS coverage and configuration have not been verified | Unknown |
| Media storage | Cloudinary signed upload path exists; full file validation, access and deletion review remains required | Partial / verify |
| CI / supply chain | GitHub Actions are used; branch rules, permissions, scanning and secret scanning require explicit inspection | Unknown |
| Virtual economy | Server-authoritative credit foundations exist in source; complete fraud, payment and settlement protections are not certified | Partial |
| Unity / remote content | Addressables and remote delivery are planned/in development; signed manifest and rollback controls require verification | Unknown |

## First execution sequence

1. Freeze a current-head snapshot of main and all security-related open PRs; map dependency order and exact-head CI status.
2. Inspect the actual authentication/session middleware and enumerate API routes from source.
3. Inspect database migrations and runtime query patterns for ownership enforcement, unsafe SQL and privilege boundaries; do not expose or retrieve production secrets.
4. Inspect AI grant, consent, audit and session-assertion code across PRs #75–#83; identify missing integration and replay protection.
5. Inspect CI workflows, dependency manifests, secret handling and deployment configuration metadata.
6. Publish a prioritized findings register and implement the highest-severity verified defect in a separate code PR.

## Definition of done

Work Plan 19 is complete only when all in-scope components have documented evidence; critical/high findings are remediated and independently retested; AI agents are permission-bounded and tenant-isolated; infrastructure and recovery controls are verified; an authorized penetration test has been completed; and Work Plan 18's final release gate records the evidence. Unknown or untested controls cannot be marked complete.


## Evidence refresh — 2026-12-06

This update records source and CI evidence observed on the current related pull-request heads. It does not certify deployment or production security.

| Component | Current evidence | Status / remaining gate |
|---|---|---|
| Social assertion issuer and replay persistence (PR #86 dependency) | PR #88 is stacked on the issuer branch. PR #88 exact head `b52a943e951d3bdeb39d30bbd640285541b139f2` has all three gateway-related workflows completed successfully. | Source and automated checks only; confirm the issuer PR's current head and CI before treating the stack as ready. |
| Assertion + grant + consent composition (PR #88) | Verifies and consumes the Social assertion before loading owner-scoped grant and explicit consent. Authorization decisions are written through the PostgreSQL audit adapter; audit failure propagates and blocks the caller. | Not wired into `server.ts` or any HTTP enforcement route. No AI endpoint/provider is enabled. |
| Missing-grant audit gap (PR #88) | The no-grant path now records an `invalid_grant` event using the verified session owner and attempted grant identifier. Migration 044 expands the audit decision constraint. Tests cover persisted denial and fail-closed audit-writer failure. Migration 040 has no foreign key from audit `grant_id` to the grants table, so a denied attempt does not require a fabricated grant row. | Migration 044 is draft source and has not been applied to production. Database integration against the deployed schema remains unverified. |
| Dependency remediation (PR #89) | Exact head `800478ddbf676ddb73512a1a655495e11da9f409`: CodeQL and production dependency audit workflows passed. | Draft/unmerged. Workflow generates a temporary dependency lock; repository still lacks a committed reproducible lockfile. Do not mark supply-chain remediation complete. |
| Security scanning (PR #87) | Exact head `a1298e316955384fd76716677ce73122177301f6`: UCENO CI passed; UCENO Security Scanning failed. | Failure remains open; inspect the scanner job logs and remediate before claiming scanning is operational. |
| Work Plan 19 baseline document (this PR) | Exact-head UCENO CI run `47489939049` completed successfully. | Documentation validation only; does not validate security controls. |

### Immediate next sequence

1. Inspect the failing PR #87 security-scanning job logs and identify the exact failure before changing workflow permissions or scanner configuration.
2. Validate the PR #88 assertion/grant/consent composition with database-backed integration tests on an isolated test database, including migration order 040–044 and audit persistence for missing grants.
3. Design and review the HTTP enforcement boundary before wiring the composition into `server.ts`. Keep provider invocation and consequential actions disabled until the boundary, rate limits, input schema, audit behavior and abuse tests are accepted.
4. Add a committed, reproducible dependency lockfile to the correct package/workspace before treating PR #89 as a complete supply-chain fix.
5. Continue the separate nine-city art gate; security CI does not change the missing imported-prefab/visual-approval release blockers.

**Release status remains blocked.** No PR in this evidence refresh is merged; no production migration, secret change, deployment, AI provider activation, marketplace payment/escrow activation or APK build was performed.


## Evidence refresh — 2026-12-06 (second pass)

The following findings supersede the earlier statements where the same PR or check is discussed. This is source/CI evidence only.

### Authentication findings confirmed from current main source

- **AUTH-001 — Session revocation gap (High):** `lib/session.ts` issues a seven-day HS256 JWT. `readSession()` verifies the token and checks the account's moderation state, but there is no per-session identifier/registry or token revocation check. `clearSession()` clears only the browser cookie. A copied token can therefore remain usable until expiry unless another account-wide control intervenes.
- **AUTH-002 — Login throttling gap (Medium):** `app/api/auth/login/route.ts` validates credentials and performs the bcrypt comparison, but no durable application-level per-account/IP/device throttle is present in that handler. Provider-level protection has not been verified.
- **AUTH-003 — Runtime schema mutation (Medium):** `app/api/auth/register/route.ts` performs `ALTER TABLE users ADD COLUMN IF NOT EXISTS account_type` inside the public registration handler. Migration 010 also adds this field. Confirm deployed schema/history before removing the runtime DDL; the intended steady state is migration-managed schema only.
- **Scope limitation:** this review did not access production credentials, database contents, hosting configuration or provider dashboards. It does not establish exploitability beyond the source-level behavior described.

### Dependency and scanner status

| Change | Exact-head evidence | Current interpretation |
|---|---|---|
| PR #89, `1018dba0808f80237bbf110b7131534cc3d30349` | UCENO CI run `47624018437` completed successfully, including npm build and public-route/auth-boundary smoke checks. Security scanning run `47624018400` completed successfully. | High-severity audit threshold passes on this head. PR remains draft/open/unmerged. |
| PR #89 dependency findings | Latest documented audit still reports eight moderate UUID advisories in the Firebase Admin / Google Cloud dependency chain. The workflow threshold is `high`; a green run is not a zero-vulnerability result. | Do not force-upgrade Firebase Admin without compatibility tests. A committed reproducible lockfile is still outstanding. |
| PR #87, `a1298e316955384fd76716677ce73122177301f6` | CodeQL passed; dependency audit failed. The captured failure used Node 20 and reported two high advisories (PostCSS and Zod) plus nine moderate findings. | PR #89's Node 22 and dependency changes address the high findings on its own branch. PR #87 itself remains draft and should not be described as operationally green. |
| PR #85 plan document | Existing plan CI passed on its earlier exact head. | Documentation-only validation; this plan remains in progress. |

### Revised implementation order

1. Finish deterministic dependency installation: generate and commit the appropriate lockfile for the root npm package, then prove clean install, build, smoke tests and audit against that lockfile. Avoid temporary lock generation as the long-term CI contract.
2. Design session revocation before writing the migration: define session ID format, token/session binding, expiry, logout semantics, revoke-one/revoke-all behavior, account deletion/disable handling, index/retention policy and rollout compatibility for existing seven-day tokens.
3. Implement login throttling using a shared durable store, with account-key and network-key controls, privacy-safe identifiers, bounded storage, retry responses and tests for distributed instances. Do not rely on in-memory counters.
4. Remove registration-time DDL only after schema compatibility is verified and migration 010 is confirmed in the deployment history.
5. Retest AI assertion PRs #83/#86/#88 as a dependency stack; they remain draft and must not be treated as enforcing any live AI HTTP endpoint until the real request boundary is integrated and tested.

**No change to release status:** PRs #85, #87 and #89 remain open/draft; no production migration, secret change, deployment, provider activation or APK build was performed.


## Session revocation implementation — 2026-12-06

A separate implementation draft is now open as [PR #91](https://github.com/ukaeke-stack/uceno-social/pull/91), based on main at `e15015656f320a13a863a77f33a3b42435767cd3`.

- Migration `015_user_sessions.sql` adds a per-user session registry with expiry and revocation timestamps.
- New session JWTs carry a UUID `jti`; the registry row is written before the cookie is issued.
- Session reads require a matching active, unexpired registry row and retain the existing account moderation checks.
- Logout revokes the current session; a server-side revoke-all primitive is available for future recovery and incident-response flows.
- Rollout notes explicitly state that legacy seven-day tokens have no `jti` and will be invalidated, requiring users to sign in again. The migration must be applied before the application code is deployed.

**Verification status at this update:** PR #91 is draft and exact-head CI is still running. No isolated PostgreSQL integration test has been completed; no production migration or deployment has occurred. Expired/revoked-row cleanup and user-facing session inventory remain outstanding. Do not mark AUTH-001 remediated until database-backed tests and a controlled deployment verification pass.
