# UCENO Unity workstation readiness and production onboarding

## Purpose

This document records the production workstation recommendation and the work that can proceed before a local Unity Editor workstation is available. It preserves the full UCENO Virtual World scope: ten distinct cities, detailed interiors, realistic avatars and animation, AI citizens, social/multiplayer systems, activities, economy, and later VR/WebXR support.

A laptop is a production-enablement requirement for the visual-content phase, not a reason to pause architecture, backend, asset research, validation, or documentation work.

## Work that can continue without a Unity workstation

The phone/cloud-only phase can safely advance:

- City briefs, district plans, building-use inventories, interior requirements, interaction specifications, and visual-reference boards.
- Asset discovery and candidate ranking, including source URLs, licence evidence, dimensions, polygon counts, texture information, checksums, and provenance records.
- Manifest schemas, automated validation, CI checks, import scripts, Addressables metadata contracts, and content-release documentation.
- Backend APIs, database migrations in review branches, gateway protocols, multiplayer reliability, social identity integration, moderation, mission/reward rules, and automated tests.
- Avatar configuration contracts, animation state/event specifications, AI citizen behaviour requirements, and performance budgets.
- Build automation and reproducible test procedures that do not falsely claim Unity Editor validation.

These activities must not be represented as completed city art, imported prefabs, functioning scenes, or device-verified content.

## Recommended workstation target

The following is a target for sustained Unity 6 development on large, detailed environments. It is a recommendation, not a claim that every lower specification is unusable.

| Component | Recommended target | Preferred headroom |
|---|---|---|
| CPU | Intel Core i7 or AMD Ryzen 7, recent generation | Core i9 / Ryzen 9 |
| Memory | 32 GB RAM | 64 GB RAM |
| GPU | NVIDIA RTX-class GPU with at least 8 GB VRAM | RTX 4080-class or better, 12–16 GB VRAM |
| Storage | 1 TB NVMe SSD | 2 TB NVMe SSD |
| Operating system | Windows 11 64-bit | Current supported Windows 11 build |
| Display | 15–17 inch, 1080p or better | 1440p |

Prioritise RAM, GPU VRAM, cooling, and SSD capacity over a thin design or cosmetic features. Confirm that the exact laptop model has upgradeable memory/storage where possible, adequate cooling under sustained load, and a genuine discrete GPU. Avoid buying based only on a CPU model name or an advertised shared-memory graphics figure.

A capable desktop workstation may offer better performance per unit of cost if portability is not essential. The project can use a laptop or desktop; the important requirement is a reliable licensed Unity production workstation.

## Software and licence setup

After the workstation is acquired:

1. Install Unity Hub and the project-compatible Unity Editor version (currently Unity 6000.3; confirm the repository's pinned version before installation).
2. Activate a legitimate Unity licence appropriate to the user's eligibility and Unity's current terms.
3. Install Android Build Support, Android SDK/NDK, and OpenJDK through the Unity-supported module workflow.
4. Install Blender and the required Git client; install the project-pinned render pipeline and Addressables packages through the project manifest rather than arbitrary upgrades.
5. Clone the UCENO repository and open the existing `unity/UCENOVirtualWorld` project without upgrading packages or scenes until a clean baseline is recorded.
6. Verify project import, compilation, package resolution, and source-control cleanliness before editing.
7. Configure Unity Build Automation credentials and build targets without committing licence files, signing keys, API tokens, or other secrets to Git.
8. Capture the Editor version, package lock, hardware profile, baseline import/build logs, and test results.

Unity licensing is not a substitute for Unity Editor validation. Cloud build automation is useful for repeatable builds, but does not replace local visual inspection, scene authoring, prefab work, animation review, profiling, or physical Android testing.

## Production sequence after workstation access

### Stage 1 — Prove the workstation

- Open the existing project at its pinned Unity version.
- Resolve package/import errors without broad upgrades.
- Compile the existing scripts and run EditMode/PlayMode tests where available.
- Verify Android toolchain configuration.
- Record a clean baseline before content work begins.

### Stage 2 — Complete one real asset end to end

Use the SolsticeBay import-only pilot as the first controlled production test:

- Select one genuine whole building or complete environment asset, not a wall, façade, modular kit, or isolated component.
- Verify the original source page, exact licence, download provenance, checksum, dimensions, scale, polygon count, texture formats, and dependencies.
- Import it into Unity and inspect materials, lighting response, normals, colliders, pivots, scale, LODs, and mobile performance.
- Author and review a real prefab; record the Unity asset GUID and source manifest.
- Confirm that the asset can be included in a versioned Addressables content build.
- Retain screenshots/logs and an explicit pass/fail decision. Do not mark the city or asset complete if any gate fails.

### Stage 3 — Establish repeatable city production

Only after the pilot passes:

- Build a city-specific visual and technical brief for each of the ten cities.
- Produce complete district kits with genuine buildings, streets, transport, vegetation, public spaces, shops, entertainment venues, and residential interiors.
- Create reusable quality-controlled materials and props without allowing generic modular pieces to masquerade as complete buildings.
- Author real scenes, prefabs, navigation, interaction points, lighting, collision, and performance configurations.
- Build and publish versioned Addressables groups with download progress, caching, retry, compatibility, and rollback tests.
- Validate each city against its own acceptance checklist. City count remains ten; quality requirements are not reduced.

### Stage 4 — Characters, activity and world simulation

- Import and validate realistic humanoid avatar rigs, retargeting, locomotion, gestures, facial/lip-sync capabilities, and social emotes.
- Implement AI citizen schedules, navigation, interaction, shop/event roles, and safe failure behaviour.
- Integrate multiplayer presence, instancing/sharding, proximity voice, private spaces, and persistence with the existing gateway/backend contracts.
- Profile representative low-, mid-, and high-tier Android devices and define adaptive rendering tiers that preserve the same world features.

## Non-negotiable production gates

- No placeholder buildings, avatars, scenes, city manifests, fabricated review approvals, or invented performance results.
- Asset discovery is not asset approval; download is not Unity import; import is not scene integration; a scene is not a released city.
- Every asset must have verifiable provenance and licence evidence.
- Every released city must pass visual, functional, technical, performance, and Addressables checks.
- Keep credentials and Unity licence material out of Git.
- Do not apply production migrations, publish Addressables, deploy production, or build/release an APK merely because the workstation is ready. Each action still requires its own verified release gate.
- Preserve the full ten-city and feature roadmap. Device-tier optimisation may adapt rendering quality and streaming behaviour, but must not remove cities or core features.

## Current limitation and next checkpoint

Until the user has a capable workstation and valid Unity Editor access, the team can advance specifications, asset research, provenance, CI, backend contracts, tests, and content tooling. It cannot honestly complete Unity scene authoring, prefab validation, visual review, Addressables publication, or physical Android verification.

The next checkpoint after workstation access is a clean Unity project import and the SolsticeBay one-asset end-to-end pilot. Scaling to all ten cities begins only after that pilot is evidenced and accepted.
