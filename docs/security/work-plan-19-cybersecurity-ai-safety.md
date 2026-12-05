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
