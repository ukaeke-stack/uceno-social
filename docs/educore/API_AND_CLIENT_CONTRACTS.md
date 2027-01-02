# EDUCORE API and Client Contracts

**Status:** Logical contracts for future implementation. Route names and payloads are proposals; verify existing UCENO conventions before coding.

## 1. API principles

- Keep domain logic in server-side application modules, not page components.
- Validate all request and response shapes.
- Enforce authorization on the server for every protected resource.
- Return stable error codes and correlation IDs.
- Use pagination for lists and explicit filters.
- Apply rate limits to authentication-adjacent, submission and search endpoints.
- Use idempotency keys for progress, assessment submission and Unity callbacks.
- Pin all learner activity to immutable published content versions.
- Never let web/mobile/Unity clients query database tables directly.

## 2. Proposed route families

| Route family | Purpose | Access |
|---|---|---|
| `GET /api/educore/catalog` | Search published courses | Public or signed-in according to catalogue policy |
| `GET /api/educore/courses/:slug` | Course summary and published version | Public preview or enrolled learner |
| `POST /api/educore/enrolments` | Enrol learner | Authenticated learner |
| `POST /api/educore/sessions` | Start/resume learning session | Authenticated learner |
| `GET /api/educore/sessions/:id` | Fetch authorized session state | Session owner or assigned teacher |
| `POST /api/educore/progress-events` | Record validated activity/checkpoint | Session owner |
| `GET /api/educore/assessments/:id` | Fetch assessment version | Eligible learner |
| `POST /api/educore/assessment-attempts` | Begin attempt | Eligible learner |
| `POST /api/educore/assessment-attempts/:id/submit` | Submit attempt | Attempt owner |
| `GET /api/educore/learners/me/progress` | Learner's progress summary | Self |
| `GET /api/educore/teacher/cohorts/:id` | Assigned cohort overview | Assigned teacher |
| `POST /api/educore/content/:id/reviews` | Submit review decision | Authorized reviewer |
| `POST /api/educore/content/:id/publish` | Publish approved version | Authorized publisher |
| `POST /api/educore/virtual-world/activities/:id/events` | Accept scoped Unity activity event | Valid scoped activity token |

The first implementation should expose only the minimum routes required by the active phase. Do not pre-build the entire route catalogue.

## 3. Standard error envelope

Use a consistent response shape conceptually equivalent to:
- `error.code`: stable machine-readable identifier;
- `error.message`: safe human-readable explanation;
- `error.correlationId`: support/debug identifier;
- optional `error.details`: field validation information safe to disclose.

Do not return stack traces, SQL details, secrets, internal role mappings or another user's existence unnecessarily.

## 4. Learning session contract

A session should bind:
- session ID;
- authenticated UCENO user ID;
- course and immutable course-version ID;
- lesson and activity IDs;
- client mode and client version;
- server-owned session state;
- created/last activity/closed timestamps.

The client may request a transition, but the server validates prerequisites and allowed transitions. A client-reported percentage is display-only; the server derives authoritative progress.

## 5. Assessment contract

An attempt pins assessment version, scoring version and allowed attempt policy. The client receives only what is appropriate for the assessment mode; protected answer keys remain server-side where needed. Submission is idempotent. Server scoring is authoritative for objective questions; human review is explicit for open responses and practical rubrics.

## 6. Unity activity contract (deferred)

- Unity is launched by a trusted UCENO application flow.
- The application server issues a short-lived token scoped to one learner, activity and content version.
- Token expiry, replay protection and revocation are defined.
- Unity receives only the manifest needed for the activity.
- Events include event ID, idempotency key, session, activity version, event type and validated payload.
- Server validates event sequence and permitted state changes.
- Unity cannot award a competency or publish an assessment result by itself.

## 7. Compatibility and versioning

Document API schema changes. Additive fields are preferred; breaking changes require explicit versioning or coordinated client rollout. Maintain compatibility for the supported Android app version window. Do not bind Unity scene names directly to course slugs; use stable activity identifiers and mapping records.
