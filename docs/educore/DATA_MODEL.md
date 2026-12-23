# EDUCORE Data Model Proposal

**Status:** Logical proposal only. No migration in this document is approved or applied.  
**Rule:** Inspect the live schema, open migration branches, migration runner and naming conventions before selecting any migration number or writing DDL.

## 1. Identity boundary

UCENO remains the system of record for users, credentials and account status. EDUCORE tables reference the existing stable user identifier. Never duplicate passwords, session tokens, email verification or account lifecycle state.

Before implementation, verify:
- exact primary-key type and name in the current `users` table;
- session lookup and revocation behavior;
- role/permission source of truth;
- account deletion/deactivation behavior;
- foreign-key conventions and database access helpers.

## 2. Proposed entities

### Taxonomy and curriculum
- `edu_frameworks`: framework/jurisdiction, name, version, publisher, effective dates.
- `edu_subjects`: stable subject taxonomy and parent relation.
- `edu_learning_outcomes`: outcome statement, level, subject and framework mapping.
- `edu_curriculum_mappings`: course/outcome/framework relationship with provenance.

### Catalogue and content
- `edu_courses`: stable course identity, owner, subject, visibility and lifecycle state.
- `edu_course_versions`: immutable version, summary, locale, region, audience, prerequisites, estimated duration and publication state.
- `edu_modules`: ordered module within a course version.
- `edu_lessons`: stable lesson identity and version relation.
- `edu_lesson_blocks`: typed, validated content block with ordering and structured payload.
- `edu_process_stages`: stage definitions, graph ordering/edges, actions, evidence, safety metadata and regional variants.
- `edu_media_assets`: media metadata, storage key, owner, licence, attribution, checksum, accessibility and review state.
- `edu_content_sources`: source citation, publisher, URL/identifier, access date, evidence type and notes.
- `edu_content_source_links`: relation between content version/block and source.
- `edu_content_reviews`: reviewer, review type, decision, rationale and timestamp.
- `edu_publication_events`: publish, withdraw and rollback audit.

### Learning activity and assessment
- `edu_enrolments`: user, course/version policy, enrolment state and timestamps.
- `edu_learning_sessions`: user, course version, client mode, session state and timestamps.
- `edu_progress_events`: append-only stage/activity events, idempotency key, client occurrence and server receipt times.
- `edu_progress_snapshots`: derived resumable state; rebuildable from events.
- `edu_assessments`: stable assessment identity.
- `edu_assessment_versions`: immutable instructions, settings and scoring policy.
- `edu_questions`: versioned question content and answer configuration.
- `edu_assessment_attempts`: learner, assessment version, start/submit times and status.
- `edu_assessment_responses`: per-question response, score and feedback.
- `edu_rubrics`: criteria, levels and scoring definitions.
- `edu_rubric_assessments`: assessor decision and rationale tied to evidence.

### Competency, classroom and governance
- `edu_competencies`: skill/competency definitions and framework mapping.
- `edu_evidence_items`: evidence type, owner, source activity, media/document references and verification state.
- `edu_competency_awards`: competency, learner, assessor/authority, evidence set, scope and status.
- `edu_cohorts`: class/group identity and owner.
- `edu_cohort_members`: membership and role.
- `edu_teacher_assignments`: teacher, cohort, learning task and due date.
- `edu_audit_events`: high-impact actions and actor.
- `edu_retention_policies`: record class, retention rule and policy version.

These names are conceptual. Final names must match repository conventions and avoid collisions with migrations already present on active branches.

## 3. Relationship outline

- UCENO user 1-to-many enrolments, sessions, attempts, evidence and cohort memberships.
- Course 1-to-many immutable course versions.
- Course version 1-to-many modules; modules 1-to-many lesson versions/blocks.
- Lesson version 1-to-many process stages and assessment references.
- Session 1-to-many progress events and assessment attempts.
- Assessment version 1-to-many questions; attempt 1-to-many responses.
- Competency award 1-to-many evidence references and one accountable assessor/authority.
- Content version 1-to-many source links and review records.

## 4. Data integrity requirements

- Use foreign keys and check constraints for valid lifecycle states.
- Unique constraints on stable slugs within their intended scope.
- Unique idempotency key within a user/session/event scope.
- Enforce one immutable version identifier per published revision.
- Prevent public reads of drafts, private submissions and withdrawn content.
- Use UTC timestamps; distinguish client event time from server receipt time.
- Index user/session/course lookup paths and event ordering.
- Avoid storing large media binaries in relational rows; store approved object references and checksums.
- Avoid over-normalizing analytics snapshots; snapshots must be rebuildable and explainable.

## 5. Progress and event semantics

A progress event should record:
- event ID and idempotency key;
- UCENO user ID;
- learning session ID;
- course, lesson and content version IDs;
- activity/stage ID and event type;
- client occurrence timestamp and server receipt timestamp;
- client mode (web, Android, immersive);
- validated event payload with strict size/schema limits.

Do not trust a client-provided event as proof of skill. Server validates allowed transitions and derives completion. A late or duplicated event must not roll back newer valid progress.

## 6. Privacy, retention and deletion

Before launch, define:
- what personal data is genuinely necessary;
- which learner records are visible to teachers, guardians or administrators and under what policy;
- retention periods by data category;
- export format and identity verification;
- account deletion/anonymization behavior;
- backups and legal retention exceptions;
- consent and age-related requirements for the target markets.

Never expose raw learner submissions in logs or public analytics. Avoid collecting precise location or sensitive personal data unless a documented feature requirement and lawful basis exist.

## 7. Migration and rollout discipline

1. Read the current main schema and all merged migrations.
2. Inspect open PRs and branches for migration-number reservations and dependencies.
3. Inspect migration runner, test database setup and rollback conventions.
4. Write an additive migration with explicit constraints and indexes.
5. Add schema-level and repository-level tests.
6. Verify migration against a disposable database matching production engine/version.
7. Confirm backup and rollback/recovery strategy.
8. Deploy schema before application code only when backward-compatible.
9. Monitor writes and consistency before enabling learner persistence.
10. Never apply a production migration as part of blueprint completion.

## 8. Decisions still requiring evidence

- Exact UCENO user primary key and role source.
- Existing database migration strategy and branch conflicts.
- Neon connection/transaction conventions.
- Whether a durable event log is needed initially or a simpler transactional progress table suffices.
- Jurisdiction-specific retention, child privacy and consent requirements.
- Media storage ownership and access policy.
- Expected scale and analytics retention costs.

Do not turn these unknowns into assumptions during implementation.
