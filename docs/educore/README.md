# EDUCORE Engineering Handover

EDUCORE is intentionally being paused after its architecture and implementation blueprint are documented. UCENO Virtual World is the sole active priority until it is complete and functional.

## Start here

1. [Master Build Blueprint](./MASTER_BUILD_BLUEPRINT.md) — product definition, system architecture, boundaries and principles.
2. [Engine Catalogue](./ENGINE_CATALOG.md) — infrastructure and engine responsibilities with acceptance criteria.
3. [Data Model](./DATA_MODEL.md) — proposed entities, integrity rules and migration discipline.
4. [API and Client Contracts](./API_AND_CLIENT_CONTRACTS.md) — proposed interfaces for web, Android, teachers and deferred Unity integration.
5. [Process Learning Specification](./PROCESS_LEARNING_SPEC.md) — reusable stage-based learning pattern and cassava pilot example.
6. [Content Governance](./CONTENT_GOVERNANCE.md) — sources, licensing, expert review, safety and publication.
7. [Delivery Roadmap](./DELIVERY_ROADMAP.md) — future implementation phases, gates and pause/restart protocol.
8. [UCENO Integration Audit](./UCENO_INTEGRATION_AUDIT.md) — point-in-time repository observations; must be refreshed before implementation resumes.

## Current implementation snapshot

The same branch contains an early standard-mode catalogue, cassava course page, interactive stage navigator and formative knowledge check. These are prototypes, not a production learning platform. The knowledge check and stage markers are browser-session state, not durable learner records. No production learner schema or Unity integration has been implemented.

## Pause directive

- Do not continue EDUCORE feature development while UCENO Virtual World is the active priority.
- Do not add EDUCORE database migrations, deployment or new subject/course production content during the pause.
- Preserve this branch and PR history.
- Resume only after the Virtual World completion gate in the roadmap is evidenced and the user directs EDUCORE restart.
- On restart, re-audit the live repository and revise this blueprint against the merged, working Virtual World architecture.
