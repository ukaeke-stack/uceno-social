# EDUCORE Risk Register and Decision Log

## Risk register

| ID | Risk | Impact | Required control / decision gate |
|---|---|---|---|
| R1 | EDUCORE and Virtual World developed concurrently | Both schedules slip; duplicated integration work | Pause EDUCORE implementation until Virtual World completion gate |
| R2 | Assumed UCENO auth/schema contract is wrong or changes | Broken access controls or data model | Reinspect actual merged code and schema before implementation |
| R3 | Migration number collision across open branches | Failed or unsafe deployments | Inspect all active migration branches and runner before DDL |
| R4 | Simulation presented as real competence | Learner harm and false qualification claims | Separate simulation evidence from supervised assessment and credentials |
| R5 | Incorrect regional vocational instructions | Physical, financial or legal harm | Region metadata, current sources and qualified local review |
| R6 | Unlicensed media or curriculum content | Copyright/licensing exposure | Rights metadata and publication gate |
| R7 | Child/learner privacy or safeguarding gaps | Exposure, abuse or regulatory risk | Age-aware policy, least privilege, retention and moderation before launch |
| R8 | AI tutor fabricates or overstates facts | Misinformation and safety risks | Ground in approved content, citations, uncertainty and human escalation |
| R9 | Offline progress conflicts or stale content | Lost progress or outdated instructions | Version pinning, idempotent sync, conflict policy and withdrawal controls |
| R10 | Unity client trusted as authority | Forged completion or competency claims | Server validation, scoped tokens and server-owned state transitions |
| R11 | Overly broad initial scope | Delayed release and untestable system | Modular monolith, staged engines and narrow vertical slices |
| R12 | Content review becomes a bottleneck | Stale or low-quality catalogue | Defined reviewer roles, risk-based cadence and transparent queue metrics |

## Decisions recorded

### D-001 — One identity system
**Decision:** UCENO remains the identity provider and account system.  
**Reason:** Avoid duplicate users, credentials and lifecycle state.  
**Revisit:** If UCENO architecture is materially replaced.

### D-002 — Standard mode is first-class
**Decision:** Core lessons and assessments must work without Unity.  
**Reason:** Accessibility, low-cost devices, broad reach and independent testing.

### D-003 — Modular monolith initially
**Decision:** Keep EDUCORE domains modular within the existing application until operational evidence justifies service extraction.  
**Reason:** Lower deployment and maintenance complexity for the initial team.

### D-004 — Immutable published content versions
**Decision:** A published course/assessment revision is immutable; changes create a new version.  
**Reason:** Reproducible learning records and auditability.

### D-005 — Simulation is not certification
**Decision:** Simulated completion cannot alone award real-world competence or regulated credentials.  
**Reason:** Protect learners and preserve the meaning of qualifications.

### D-006 — Sequential project execution
**Decision:** Finish the EDUCORE blueprint, pause EDUCORE implementation, and focus engineering capacity on UCENO Virtual World. Resume EDUCORE only after Virtual World is complete and functional and the user directs restart.  
**Reason:** Avoid parallel workstreams undermining delivery focus.

## Open decisions for restart

- Exact UCENO user ID and role contracts.
- Child/guardian consent and safeguarding model by launch jurisdiction.
- Initial curriculum framework(s), languages and age bands.
- Initial expert-review partners and content licensing approach.
- Media storage and offline delivery implementation.
- Initial launch subjects after agriculture pilot.
- Data retention, export and deletion policy.
- Whether event-sourced progress is warranted or transactional progress tables are sufficient.
- AI provider, privacy terms, model evaluation and cost controls.
