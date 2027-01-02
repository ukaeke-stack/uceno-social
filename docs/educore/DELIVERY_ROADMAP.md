# EDUCORE Delivery Roadmap, Gates and Pause Protocol

## 1. Priority decision

EDUCORE and UCENO Virtual World will not be developed as two concurrent active workstreams. EDUCORE receives a bounded architecture and engineering handover now, then active implementation pauses. UCENO Virtual World becomes the sole active priority until its completion criteria are evidenced.

This is a sequencing decision, not cancellation. Preserve EDUCORE documentation, prototype code, branch and pull request. Do not delete or merge unfinished work merely to create a clean pause.

## 2. Blueprint-completion work (current bounded phase)

Complete only the material needed to make EDUCORE implementation understandable and resumable:
- system architecture and domain boundaries;
- engine/infrastructure catalogue;
- logical data model and migration cautions;
- content governance and review workflow;
- learning process and lesson contracts;
- security, privacy, safeguarding and accessibility requirements;
- API/client/Unity integration contracts;
- implementation sequence, acceptance gates and risk register;
- explicit pause/handover record.

Do not expand the cassava prototype into a full production course during this phase. Do not create persistent learner data or introduce production migrations.

## 3. EDUCORE implementation phases (future; not active)

### E0 — Foundation revalidation
Reinspect the UCENO repository, main branch, PR dependency graph, auth/session contracts, database schema, migration runner, media storage, deployment and security posture. Confirm which assumptions in this blueprint remain true.

**Exit gate:** signed-off architecture decision record with exact repository evidence and unresolved questions.

### E1 — Platform foundation
Implement identity adapter, authorization policy, typed application services, catalogue, content versioning and publication controls.

**Exit gate:** permission tests, immutable published versions, draft isolation, source/licence metadata and successful CI.

### E2 — Standard learning runtime
Implement lesson renderer, process-stage engine, session orchestration, accessibility and offline-aware behavior.

**Exit gate:** complete standard-mode course from enrolment through stage activities with deterministic tests and mobile smoke coverage.

### E3 — Progress and assessment
Implement durable progress, idempotent event writes, assessment attempts, scoring, feedback and resume across devices.

**Exit gate:** concurrency, replay, authorization, migration and data-retention tests pass; no false claim of practical qualification.

### E4 — Teacher and competency workflows
Implement cohorts, teacher permissions, assignment, review rubrics, evidence portfolio and competency decision workflows.

**Exit gate:** cross-learner isolation and audited assessor decisions verified.

### E5 — Content operations and breadth
Implement author/reviewer workspace, workflow queues, curriculum mappings, localization, media pipeline and a carefully reviewed initial subject portfolio.

**Exit gate:** publication governance tested end-to-end; subject experts sign off the launch set.

### E6 — Adaptive and AI assistance
Add explainable rule-based recommendations, then bounded AI tutor support grounded in approved content.

**Exit gate:** evaluation, source traceability, privacy, age-appropriate controls, safety escalation and human review validated.

### E7 — Virtual World integration
Only after UCENO Virtual World is complete and functional, implement the scoped adapter and Unity activity contracts.

**Exit gate:** authenticated launch, activity version pinning, event validation, reconnection/idempotency and standard-mode equivalence tested.

### E8 — Controlled release and operation
Security review, load/performance testing, backup/restore, incident response, analytics, accessibility audit, operational ownership and staged rollout.

**Exit gate:** production readiness review and explicit product-owner release decision.

## 4. UCENO Virtual World completion gate

EDUCORE implementation must not resume merely because a Unity scene renders or a PR is merged. The Virtual World must demonstrate:
- agreed core world experience runs reliably in the target Android environment;
- account/session entry uses the existing UCENO identity safely;
- core navigation, movement, interaction and persistence work end-to-end;
- server APIs and world data contracts are stable and documented;
- critical defects are resolved and regression checks pass;
- build/install/update process is repeatable;
- performance, memory, connectivity and device compatibility are acceptable for the supported device class;
- CI and required automated tests pass;
- manual device testing is recorded;
- known limitations and ownership are documented.

The precise Virtual World acceptance checklist must be taken from its active project requirements and open PRs, not invented here. Completion requires evidence and the user's direction to restart EDUCORE.

## 5. Pause protocol

When the blueprint handover is complete:
1. Stop EDUCORE feature implementation.
2. Do not merge PR #130 automatically; keep it draft until the user decides how to preserve or merge the documentation/prototype.
3. Record the final EDUCORE branch head, PR state, CI state and changed files.
4. Add a pause note with the exact restart condition.
5. Switch active development attention to UCENO Virtual World only.
6. Do not run EDUCORE migrations, deployment, content expansion or parallel feature branches.
7. If urgent EDUCORE security or data-loss issues arise, make only the minimum corrective change and report why the pause was interrupted.

## 6. Restart checklist

Before restarting EDUCORE:
- User confirms Virtual World completion gate has been met.
- Inspect latest UCENO main and all relevant PRs/CI.
- Revalidate architecture against actual merged code.
- Review open migration numbering and schema drift.
- Reconfirm privacy, child-safety, licensing and content-review requirements.
- Reprioritize roadmap based on actual Virtual World architecture and current platform capabilities.
- Create a fresh, reviewable implementation increment from the canonical branch.

## 7. Progress reporting

Report separate figures:
- Blueprint handover completion: measured by completed and reviewed deliverables.
- EDUCORE implementation: do not count blueprint documents as completed production engines.
- UCENO Virtual World: report independently from its verified backlog and acceptance gates.

Never report EDUCORE as nearly complete because the design is complete. The platform remains unbuilt until its engines are implemented, tested and operated.
