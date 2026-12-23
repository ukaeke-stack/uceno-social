# EDUCORE Engine and Infrastructure Catalogue

This document defines the major engines, their responsibilities, boundaries, inputs/outputs and minimum acceptance requirements. It is an implementation map, not a claim that these engines are already built.

## Platform foundation

| Component | Responsibility | Minimum acceptance |
|---|---|---|
| UCENO identity adapter | Resolve existing signed-in user and role claims | Uses verified UCENO session contract; no duplicate account store |
| Authorization/policy layer | Enforce learner, teacher, reviewer and admin permissions | Server-side deny-by-default tests for each protected operation |
| API/application layer | Validate requests and coordinate domain use cases | Typed schemas, stable errors, rate limits and request tracing |
| Persistence layer | Store versioned content and learning records | Additive migrations, indexes, constraints, backups and restore test |
| Media delivery | Serve approved learning assets | Ownership, licence, type/size checks, captions and responsive delivery |
| Event/audit foundation | Record important state changes | Idempotent event handling and immutable audit for sensitive actions |
| Observability | Monitor failures and performance | Dashboards/alerts without leaking learner data |

## Learning engines

### 1. Curriculum and taxonomy engine
Models subjects, disciplines, strands, topics, learning outcomes, grade/level frameworks, prerequisites, qualifications and regional curriculum mappings.

Acceptance:
- A course can map to multiple frameworks without duplicating course content.
- Framework versions and jurisdiction are explicit.
- Conflicting mappings can coexist with provenance.

### 2. Catalogue and discovery engine
Searches and filters published pathways, courses, modules and lessons by subject, age/level, language, region, delivery mode, duration and accessibility.

Acceptance:
- Draft and withdrawn content never appears in public catalogue responses.
- Search results expose the published version and review status appropriate to the viewer.
- Filters are tested for combinations and empty states.

### 3. Content authoring and version engine
Supports typed content blocks, drafts, revision history, preview, review, approval, publication, withdrawal and rollback to a previous published version.

Acceptance:
- Published versions are immutable.
- A revision cannot bypass required reviews.
- Media rights and sources are mandatory where applicable.
- Rendering sanitizes untrusted content.

### 4. Process-learning engine
Runs reusable stage graphs for practical and conceptual workflows. Supports linear, branching, repeatable and teacher-gated stages.

Acceptance:
- Stage transitions are validated by server-owned rules.
- Replaying an event does not duplicate progress.
- A learner can resume from a valid checkpoint.
- Branches and prerequisites have automated tests.

### 5. Lesson presentation engine
Renders typed lesson blocks in web/mobile and supplies equivalent activity manifests to approved clients.

Acceptance:
- Accessible controls and keyboard navigation.
- Captions/transcripts for media where required.
- No dependency on Unity for core lesson completion.
- Unsupported block types fail safely and visibly.

### 6. Assessment engine
Supports question banks, objective tests, free-response submissions, practical rubrics, formative checks, summative assessments, feedback and attempts.

Acceptance:
- Assessment versions are pinned to attempts.
- Scoring rules are deterministic and tested.
- Randomization uses recorded seeds/versions where reproducibility matters.
- Teacher overrides require reasons and audit events.
- Practice quizzes cannot masquerade as formal credentials.

### 7. Progress and learning-session engine
Creates enrolments and resumable sessions; stores stage checkpoints, activity events, completion rules and timestamps.

Acceptance:
- Progress survives device changes for authenticated learners.
- Concurrent devices cannot corrupt the record.
- Duplicate requests are idempotent.
- A learner's progress remains tied to the exact course version.

### 8. Competency and evidence engine
Maps learning outcomes to skill statements, proficiency levels and evidence. Supports teacher observation and external assessor workflows where appropriate.

Acceptance:
- Evidence includes creator, date, rubric, assessor and context.
- Simulation-only evidence is explicitly labelled.
- Competency awards have authority, scope, expiry/review rules where relevant.
- No regulated credential is issued without approved authority.

### 9. Classroom and teacher engine
Supports cohorts, teacher assignments, schedules, feedback, attendance where justified, group tasks and controlled learner support.

Acceptance:
- Teacher access is scoped to assigned cohorts.
- Learners cannot access another learner's private work.
- Teacher actions are audited.
- Safeguarding and communication policies precede direct messaging.

### 10. Adaptive learning and recommendation engine
Recommends next lessons using learner goals, prerequisite mastery, assessment evidence and declared preferences. Starts with transparent rules before considering machine learning.

Acceptance:
- Recommendations include understandable reasons.
- Learners can override recommendations.
- Sensitive traits are not inferred or used for ranking.
- Recommendations do not hide curriculum access or penalize low-bandwidth users.

### 11. Simulation engine
Defines safe scenarios, states, decisions, consequences, hints and reset/retry behavior. Can be 2D, interactive diagram, browser simulation or immersive activity.

Acceptance:
- Scenario logic is deterministic and unit-tested.
- Hazards and simplifications are declared.
- The system distinguishes simulated outcomes from real-world evidence.
- Unsafe real-world instructions are not generated from a simulation prompt.

### 12. Virtual World adapter (deferred)
Maps EDUCORE activity contracts to UCENO Virtual World sessions, scene identifiers, interaction events and validated completion callbacks.

Acceptance:
- Uses an authenticated, short-lived, scoped token.
- Has no direct database access from Unity.
- Handles offline/reconnect and duplicate callbacks.
- The same learning outcome remains accessible through standard mode.

### 13. AI tutor and learning assistant
Explains approved content, asks guided questions, gives formative hints and supports language accessibility. It must retrieve from approved/versioned content and show uncertainty.

Acceptance:
- Does not invent citations or override approved safety content.
- Separates sourced facts from generated explanations.
- Escalates to teacher/human support for high-risk or uncertain matters.
- Has age-appropriate controls, privacy safeguards and abuse monitoring.
- AI cannot publish curriculum or award credentials autonomously.

### 14. Analytics and reporting engine
Reports learning engagement, outcome attainment, course quality and operational reliability with privacy controls.

Acceptance:
- Defines each metric and denominator.
- Separates engagement from learning achievement.
- Provides aggregate reporting by default.
- Applies role-based access and small-group privacy protections.

### 15. Localization and offline engine
Supports translated content, locale variants, downloadable packs, resumable sync and low-bandwidth media choices.

Acceptance:
- Locale-specific versions preserve source lineage.
- Sync handles conflicts and retries.
- Offline content is encrypted where required and has expiry/revocation rules.
- Learners can identify stale or withdrawn offline content.

## Shared cross-engine contracts

- Every content entity has a stable ID and immutable version.
- Every learner activity has a session ID and idempotency key.
- Every event has an occurrence timestamp and server receipt timestamp.
- Every assessment attempt pins assessment and rubric versions.
- Every competency claim points to evidence and an assessor/authority.
- Every media asset has ownership/licence/provenance metadata.
- Every client consumes API contracts; clients do not access database tables directly.

## Recommended implementation order

1. Identity adapter, authorization, catalogue/content versioning.
2. Process-learning and standard lesson presentation.
3. Progress/session persistence and assessment.
4. Teacher/classroom and competency evidence.
5. Content governance, analytics and offline support.
6. Adaptive recommendations and AI tutor with strict source controls.
7. Virtual World adapter after Unity completion gate.

Do not build all engines simultaneously. Deliver each as a tested vertical slice with explicit acceptance evidence.
