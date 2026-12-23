# EDUCORE architecture and UCENO integration

**Status:** Proposed architecture baseline; implementation has not yet started.
**Parent product:** UCENO ecosystem.
**Primary integration target:** UCENO Virtual World.
**Standalone target:** EDUCORE web and Android experiences using the same learning services.

## 1. Product boundary

EDUCORE is an independent education domain within the UCENO ecosystem. It must be usable without entering the 3D world, while selected lessons and simulations can be launched from UCENO Virtual World.

EDUCORE is not a Unity-only product and must not depend on Unity being installed or available. The web/mobile learning experience is the baseline client. Unity is an immersive client for suitable lessons.

The five initial product areas are:

1. **MINDCRAFT** — adaptive tutoring, explanations, practice and revision.
2. **EDUVERSE** — immersive places, demonstrations, field trips and laboratories.
3. **SKILLFORGE** — vocational and practical skill pathways.
4. **REALWORLD** — applying academic knowledge to realistic situations.
5. **THINKLAB** — reasoning, investigation, creativity and problem-solving.

These are product areas over shared learning services, not five separate backends.

## 2. Integration principle: shared services, separate clients

Use the existing UCENO identity and account system after its current contracts and authorization rules have been inspected. Do not create a second student login or duplicate profile store.

Recommended logical components:

- EDUCORE web/mobile client.
- UCENO Virtual World Unity client.
- EDUCORE API/domain module in the existing TypeScript backend where the current architecture supports it.
- Existing PostgreSQL/Neon data platform, with additive EDUCORE-owned tables and migrations only after schema review.
- Object storage/CDN for approved media, 3D assets, lesson resources and downloadable content.
- AI provider adapter behind server-side authorization, safety, cost and retention controls.
- Versioned content catalogue and simulation manifests.
- Assessment and competency-record services.

Keep the first implementation a modular addition to the current repository unless an evidence-based technical constraint proves a separate deployable service is necessary. Do not create a second database or duplicate infrastructure merely for product separation.

## 3. Client modes

### Standard learning mode

Must work on ordinary Android phones, tablets and desktop browsers. It provides course navigation, text, diagrams, accessible media, AI tutoring, quizzes, process steps, progress and assessments.

### Immersive mode

Unity launches a specific EDUCORE lesson or simulation through a versioned lesson/simulation identifier. The Unity client requests the manifest and authorized content from the backend. It reports learning events and assessment evidence through authenticated APIs.

A user must be able to complete a meaningful lesson without 3D hardware. Where a simulation is essential, provide an equivalent lower-resource interactive or guided alternative where educationally valid.

## 4. Process-learning model

A lesson is not limited to a video or a sequence of text pages. It may contain:

- Learning outcomes and prerequisite knowledge.
- Context, location and source material.
- Materials, tools and safety requirements.
- Ordered stages and optional branches.
- Demonstration media or a 3D scene.
- Student actions and decision points.
- Expected observations and feedback.
- Common mistakes and corrective guidance.
- Knowledge checks and practical assessments.
- Evidence requirements and scoring rubric.
- References, reviewer and content version.

A process stage may be explanatory, observational, interactive, simulated, supervised real-world practice, or assessment. Do not label a simulated action as proof of real-world competence.

## 5. Content and evidence integrity

Every published lesson must carry:
- Subject, topic, level/age range and curriculum mapping where applicable.
- Locale/region and any regional applicability.
- Named author/reviewer and review date.
- Source references and asset provenance/licence records.
- Content version and publication state.
- Safety classification and required supervision.
- Accessibility alternatives.
- Assessment criteria and known limitations.

Historical content must distinguish primary evidence, scholarly consensus, contested interpretation and artistic reconstruction.

Scientific and agricultural content must be reviewed for correctness and local applicability. Advice that depends on soil, climate, crop variety, law or local practice must state its context rather than present one method as universal.

3D scenes must not be treated as historical or scientific evidence by themselves. Reconstructed scenes must be labelled as reconstructions.

## 6. Core domain boundaries

- **Catalogue:** subjects, courses, lessons, modules, prerequisites and curriculum mappings.
- **Content:** versioned stages, media, source records, scene manifests and localization.
- **Learning activity:** enrolments, sessions, bookmarks and progress.
- **Simulation:** scenario versions, action definitions, state transitions and event records.
- **Assessment:** questions, rubrics, submissions, attempts and reviewed outcomes.
- **Competency:** evidence-backed achievements, assessor identity and verification status.
- **Teacher tools:** class rosters, assignments, moderation and feedback.
- **AI tutoring:** context assembly, constrained assistance, evaluation and safety.
- **Integration:** UCENO identity mapping, Unity launch tickets and event contracts.

Keep domain logic out of UI components and Unity scene scripts. APIs enforce authorization and validate every client-supplied identifier.

## 7. Identity, privacy and child safety

- Reuse UCENO authentication; verify the actual session and user-ID contract before implementation.
- Enforce server-side ownership and role checks for students, teachers, guardians and administrators.
- Collect only data needed for learning and safety.
- Do not expose private student progress to other students.
- Design age-appropriate experiences and guardian/school controls where legally required.
- Do not use student conversations or submissions for model training without an explicit, lawful basis and appropriate consent.
- Keep AI credentials server-side.
- Provide deletion, export, retention and audit policies before public launch.
- Do not claim a certificate is externally accredited or employer-recognised unless that status is independently established.

## 8. Unity integration and content delivery

Do not replace the current UCENO player, movement, camera, input, world gateway, session or content-delivery systems.

First inspect the actual merged Unity project and its contracts. Existing work in unmerged pull requests is not part of the main-branch baseline and must not be assumed to be available.

Where the merged Unity project supports it, use its existing Addressables/content-delivery path for separately versioned educational scenes and assets. Avoid a second asset loader. A lesson launch should pass a stable lesson ID and content version, not raw privileged URLs or credentials.

The Unity client must handle:
- authorization failure;
- unavailable or incompatible content versions;
- low storage and interrupted downloads;
- cancellation and stale requests;
- offline access only to explicitly cached/licensed content;
- return to the originating world location;
- bounded telemetry and reconnect behavior.

A content-only update should not require a full application rebuild when the established delivery system supports it. Code, native plugin or player changes may still require a new build.

## 9. Initial pilot

Build one complete, reviewable process-learning pathway: **Cassava Cultivation — from site selection and land preparation through planting, crop management, harvesting and safe processing**.

The pilot must be available in standard mode first. Add a Unity scene only after the process model, content review, interaction contract and low-resource alternative are validated.

Pilot stages:
1. Select and assess a site.
2. Clear land using locally appropriate, safe methods.
3. Prepare soil and manage organic matter.
4. Form ridges or mounds where appropriate to local conditions.
5. Select healthy planting material.
6. Prepare and plant stem cuttings.
7. Manage weeds, nutrients, moisture and crop health.
8. Monitor growth and identify common problems.
9. Assess maturity and harvest.
10. Handle and process roots safely.
11. Calculate production costs, yield and revenue.

The lesson must explain that exact practices vary by location, variety, season, soil and extension guidance. Cassava processing must include the need for appropriate detoxification and food-safety steps; the simulation must not imply that raw cassava is ready to eat.

## 10. Delivery sequence

1. Audit the current UCENO main branch, authentication, database conventions, API patterns and Unity contracts.
2. Agree the EDUCORE content model and API boundaries.
3. Implement a minimal catalogue and lesson read path using existing authentication.
4. Add the cassava process lesson in standard mode with reviewed content.
5. Add assessment, progress and evidence records.
6. Integrate a Unity lesson launch using existing world/session/content infrastructure.
7. Expand to history, geography, biology, sciences, agriculture, engineering, arts, culture and vocational learning.
8. Release EDUCORE as an independent web/Android entry point using the same services.

## 11. Non-goals and release controls

This architecture document does not authorize production database migrations, deployment, secrets, paid services, Unity publishing, APK release or public claims of accreditation.

Do not merge or rewrite unrelated UCENO work. Do not merge stacked Virtual World pull requests as a shortcut to EDUCORE integration. Each dependency must be reviewed and tested on its own merits.

## 12. Definition of done for the first technical increment

- EDUCORE boundaries and integration contracts are documented.
- Existing UCENO identity and data ownership are not duplicated.
- A student can access the standard learning experience without Unity.
- A Unity lesson can be launched only through an authenticated, versioned contract.
- Content provenance, safety, accessibility and regional review are represented in the content model.
- Automated tests cover authorization, version mismatch and invalid lesson identifiers.
- Existing UCENO build and relevant tests pass.
