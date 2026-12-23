# EDUCORE Master Build Blueprint

**Status:** Architecture and implementation specification; not authorization to continue active product development.  
**Execution state:** PAUSED after blueprint completion, pending UCENO Virtual World completion and functional verification.  
**Product owner:** UCENO  
**Canonical integration repository:** `ukaeke-stack/uceno-social`

## 1. Purpose and product definition

EDUCORE is UCENO's structured, interactive learning system. It must teach both conceptual knowledge and practical processes through guided explanation, visual demonstration, learner decisions, simulation, feedback, assessment and evidence of learning. It is not merely a video library, a chatbot, a collection of 3D scenes, or a replacement for accredited schools and professional supervision.

EDUCORE will support:
- Academic subjects and foundational literacy/numeracy.
- Natural and applied sciences, mathematics, computing and engineering.
- Agriculture, food systems, manufacturing, construction and trades.
- History, geography, culture, arts and environmental studies.
- Health education and other carefully governed domains.
- Career exploration, entrepreneurship and practical problem-solving.

The system must be globally extensible while representing local curricula, languages, environments, laws, practices and resource constraints accurately.

## 2. Product principles

1. **One learning platform, multiple delivery modes.** Standard web/mobile learning is first-class; immersive UCENO Virtual World is an additional client, not a separate learning system.
2. **One reusable process engine.** A cassava course, a chemistry experiment and a manufacturing workflow use the same underlying learning-stage model with domain-specific content and safeguards.
3. **Evidence before claims.** Content, sources, revisions, assessments and competency decisions must be traceable.
4. **Local context is explicit.** Never imply that a regional technique, curriculum, law or safety standard is universal.
5. **Accessible by default.** Low bandwidth, smaller screens, captions, keyboard navigation, readable language and downloadable learning packs are core requirements.
6. **Learner safety is a system requirement.** Age-appropriate experiences, privacy controls, moderation and hazard-specific restrictions are designed into the platform.
7. **Simulation is not real-world certification.** Practical competence requires suitable real-world observation and qualified assessment.
8. **Reuse UCENO foundations.** Reuse identity, profile, permissions, media, notifications and platform infrastructure after their contracts are verified. Avoid parallel accounts and duplicated services.
9. **Content and software have separate release cycles.** A reviewed lesson update should not require a full app release when the delivery technology permits it.
10. **Build only what can be tested and operated.** Every engine requires observability, failure handling, data ownership and acceptance criteria.

## 3. System context

### Learner-facing clients
- EDUCORE web experience within UCENO.
- Android experience through the existing Capacitor application.
- EDUCORE standard-mode screens available without Unity or 3D hardware.
- Immersive learning spaces delivered through UCENO Virtual World when its integration contracts are stable.
- Teacher and facilitator workspace.
- Content authoring, review and administration workspace.

### Shared platform services
- UCENO authentication and user identity.
- Role and permission enforcement.
- Existing profile and social graph where appropriate.
- Media storage and delivery.
- Notifications and messaging where appropriate.
- Existing platform observability, deployment and database conventions.

### EDUCORE-owned domain services
- Learning catalogue and curriculum mapping.
- Course, module, lesson and process-stage delivery.
- Learning-session orchestration and progress.
- Assessment, feedback and attempts.
- Competency framework and evidence portfolio.
- Content provenance, review and publication.
- Teacher cohorts, assignments and learner support.
- Recommendation and adaptive sequencing.
- Simulation adapters and virtual-world activity contracts.
- Reporting and learning analytics.

EDUCORE domain ownership must remain distinct from UCENO account ownership. A learner is a UCENO user with EDUCORE enrolments and learning records, not a second EDUCORE identity.

## 4. Logical architecture

Use a modular monolith initially, aligned with the existing Next.js and Neon stack. Do not split into microservices until measurable scaling, deployment or ownership constraints justify it.

Suggested domain modules:
- `identity-adapter`: consumes verified UCENO user/session and authorization contracts.
- `catalog`: subjects, pathways, courses, modules, lessons and published versions.
- `content`: typed blocks, media references, sources, licences and revisions.
- `process-learning`: reusable stage graph and activity orchestration.
- `assessment`: question banks, rubrics, attempts, feedback and scoring.
- `progress`: enrolments, checkpoints, resumable state and completion rules.
- `competency`: skills, levels, evidence and assessment decisions.
- `classroom`: teachers, cohorts, schedules, assignments and feedback.
- `simulation`: scenario definitions, state transitions and client adapters.
- `virtual-world-adapter`: mapping from learning activities to approved Unity experiences.
- `recommendation`: explainable next-step suggestions.
- `governance`: content review, safeguarding, audit and publication approvals.
- `analytics`: privacy-aware aggregate reporting and operational measures.

Keep domain logic independent of React components and Unity scenes. UI clients call stable application interfaces; Unity does not connect directly to the database.

## 5. Core learning lifecycle

1. Discover a subject, pathway or course.
2. Review audience, prerequisites, region, language, version and expected outcomes.
3. Enrol or begin an allowed open lesson.
4. Create a learning session bound to a published content version.
5. Present explanation, demonstration, activity and learning resources.
6. Capture learner choices, work products and checkpoint results.
7. Provide feedback and a chance to retry or seek help.
8. Assess outcomes against explicit criteria.
9. Record progress and evidence with provenance.
10. Recommend the next suitable learning activity.
11. Where applicable, a qualified human reviews practical evidence.
12. Preserve an auditable record of content version and assessment method.

## 6. Standard lesson contract

A lesson is a versioned collection of typed blocks, not arbitrary HTML. Block types may include:
- explanatory text and structured reading;
- image, diagram, audio and captioned video;
- step-by-step demonstration;
- interactive question or knowledge check;
- branching decision;
- safe simulation;
- field observation or project task;
- downloadable/offline resource;
- reflection and learner submission;
- teacher-led activity.

Each lesson defines outcomes, target audience, prerequisites, estimated time, language, locale, accessibility metadata, required resources, source citations, safety classification, review state and version.

## 7. Process-learning engine

Represent practical learning as a directed sequence or graph of stages. A stage may contain:
- purpose and prerequisite knowledge;
- materials/resources (informational only where hazards exist);
- demonstration and annotated steps;
- learner decision or activity;
- state transition and feedback;
- expected evidence;
- safety boundary and escalation instruction;
- region-specific variation;
- completion criteria.

The engine must support linear, branching, repeatable and instructor-gated stages. It must not encode one universal sequence where practice genuinely varies. Simulation state is deterministic and testable; it is not an unvalidated substitute for scientific or professional advice.

## 8. Data ownership and records

The detailed entity proposal is in [DATA_MODEL.md](./DATA_MODEL.md). Key rules:
- UCENO owns user identity; EDUCORE references the stable user ID.
- Published course versions are immutable. Revisions create new versions.
- A learning session pins the content version used.
- Progress events and assessment attempts are append-only where practical.
- Corrections use explicit superseding records, not silent historical edits.
- Store timestamps in UTC; render in the learner's locale.
- Separate practice score, course completion, teacher judgement and externally accredited qualification.
- Keep private learner submissions private by default.
- Define retention, export and deletion behavior before collecting sensitive learner data.

## 9. Integration with UCENO Virtual World

Virtual World integration is deliberately deferred until the Unity project is complete and functional.

When resumed:
- Unity receives a short-lived, scoped session/activity token from the trusted UCENO application layer.
- Unity requests a published activity manifest and reports signed/validated activity events through a server endpoint.
- Unity never receives database credentials or unrestricted API access.
- Activity identifiers map to EDUCORE lesson/stage IDs and immutable versions.
- A reconnect can resume a server-recognized activity without duplicating completion events.
- Standard-mode completion remains possible without entering a 3D world.
- Unity scenes are presentation/simulation clients; EDUCORE owns learning outcomes, assessment records and content governance.

## 10. Security, safeguarding and privacy

- Enforce authorization server-side for every learner, teacher and administrator operation.
- Apply least privilege and deny-by-default access to learner records.
- Avoid exposing private learner data in public catalogue endpoints or logs.
- Establish age-appropriate account, consent, communication and moderation policies before opening learner-to-learner or adult-to-minor interactions.
- Minimize personal data; define retention and deletion workflows.
- Validate uploads, media types, file sizes and ownership.
- Rate-limit sensitive endpoints and protect assessment attempts against trivial replay/tampering.
- Audit high-impact actions: role changes, publication, grading overrides, exports and record corrections.
- Do not use learner data to train external models without a separately reviewed legal, consent and privacy basis.

## 11. Content integrity and editorial governance

Every published item must identify:
- author or responsible organization;
- source references and access dates;
- licence/permission status for text, images, audio, video and datasets;
- region, language and intended audience;
- review status, reviewer role and review date;
- version and change history;
- safety and sensitivity classification;
- whether reconstructions, generated assets or disputed interpretations are present.

History must distinguish primary evidence, scholarly interpretation, oral tradition and creative reconstruction. Science and vocational material must identify uncertainty and local dependencies. Unreviewed material remains visibly in draft or preview status and cannot be represented as approved instruction.

## 12. Reliability and observability

Instrument catalogue delivery, lesson loading, session creation, progress writes, assessment submission and media delivery. Track errors, latency, retry rates, abandoned sessions and data consistency. Use structured logs with request/session IDs but exclude secrets and unnecessary learner content. Provide backups, tested restoration and migration rollback plans before persistent learner data is introduced.

## 13. Non-goals for the first release

- Replacing schools, teachers, universities or regulated professional training.
- Claiming real-world competence from simulation completion.
- Building a separate authentication provider.
- Microservices without evidence that modular monolith boundaries are insufficient.
- Generative AI publishing lessons without expert review.
- Universal one-size-fits-all regional instructions.
- Requiring a 3D device to access core education.
- Integrating unfinished Unity branches as if they were stable APIs.

## 14. Build sequence and pause rule

The build sequence and gate definitions are in [DELIVERY_ROADMAP.md](./DELIVERY_ROADMAP.md). The engine inventory is in [ENGINE_CATALOG.md](./ENGINE_CATALOG.md).

**Current directive:** complete and verify the EDUCORE blueprint and its engineering handover, then pause active EDUCORE development. Prioritize UCENO Virtual World until it is complete and functional. Do not run parallel EDUCORE feature work during that period. Preserve the branch, documentation, initial course prototype and PR history. Resume only after the Virtual World completion gate is evidenced and the user directs the restart.
