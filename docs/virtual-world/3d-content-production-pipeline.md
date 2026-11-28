# UCENO 3D World Content Production Pipeline

Status: proposed production standard  
Scope: all UCENO Virtual World cities, districts, buildings, interiors, props, vehicles, vegetation, avatars, animation, VFX and environment audio.

## 1. Objective and non-negotiable rules

Turn source assets into complete, visually approved, performant Unity content that can be delivered through versioned Addressables. Discovery, download, binary integrity, Unity import, visual approval and release are separate states.

- Never count a search result, downloaded file, GLB, placeholder, empty folder or generated manifest as a finished city asset.
- Never weaken licence, source provenance, realism, city-fit, geometry, texture, LOD, collision or performance requirements to satisfy a numeric target.
- Never mark an asset approved before an authorised human visual review and a successful Unity import.
- Never publish content before automated validation, visual sign-off and Addressables build verification.
- Preserve the full ten-city product vision. The existing nine-city acquisition gate is an intermediate content gate, not a reduction of the total product scope.
- Keep production database migrations, production deployment, Paystack, escrow and APK release outside this content pipeline.

## 2. Production ownership and working model

The recommended immediate operating model is a dedicated Unity technical artist / environment-art partner with a licensed workstation, backed by automated cloud CI and Unity Build Automation where available. This resolves the current phone-only workstation constraint without making the whole project dependent on an unproven cloud editor workflow.

Responsibilities:
- Art direction: approve city identity, visual references, style consistency and final visual quality.
- 3D/environment artist: model or prepare source meshes, UVs, materials, textures, LODs and collision geometry.
- Unity technical artist: import assets, create prefabs, configure materials, colliders, lighting, scenes, Addressables and exports.
- Engineering/CI: maintain deterministic validators, provenance, build automation, runtime integration and performance tests.
- Product owner: approve scope and visual acceptance. No contractor may silently lower the quality gates.

Cloud Unity automation remains the repeatable build/import verification path. It does not replace the artist's workstation or visual judgement.

## 3. Content taxonomy and city briefs

Every asset must be assigned to one canonical type and one or more city/district contexts:
- Architecture: complete buildings, towers, houses, offices, malls, civic buildings, hotels, arenas and transport hubs.
- Building modules: walls, floors, windows, doors, roofs and modular kits. These are components, never counted as complete buildings.
- Interiors: rooms, kitchens, bathrooms, furniture, fixtures and decorations.
- Public realm: roads, pavements, bridges, plazas, street furniture, signage and lighting.
- Environment: terrain, water, vegetation, rocks, sky/HDRI and weather elements.
- Mobility: cars, buses, trains, bicycles, boats and aircraft.
- Characters: humanoid avatars, citizens, creatures and crowds.
- Animation: locomotion, gestures, facial animation, social actions, work routines and interaction clips.
- Experiences: shops, entertainment venues, sports facilities, adventure locations and interactive set pieces.
- Audio/VFX: ambient sound, spatial audio, particles, weather and effects.

Each city brief must state its identity, climate, palette, skyline silhouette, architectural language, districts, landmarks, residential/commercial/civic mix, signature experiences and required interiors. Reusable components are permitted, but city identities must remain visibly distinct.

## 4. Stage-gated production workflow

### Gate 0 — Brief and reference approval
Create an approved city/district brief with visual references, scale assumptions, target device tier, content list and interaction requirements. Do not acquire assets against vague city names alone.

### Gate 1 — Discovery
Search multiple lawful sources and internal/original production. Record candidates only. Discovery output must never change an asset to approved. Search for complete buildings separately from modular components and props.

### Gate 2 — Source and licence verification
For each candidate record the exact source page, provider, asset ID, author when available, licence name/version, licence URL, permitted commercial use, attribution obligations, acquisition date, source download URL and checksum. Reject unclear, incompatible, restricted or unverifiable rights. Do not assume a provider-wide licence without checking the selected asset record.

### Gate 3 — Technical and visual intake
Verify file type, file size, dimensions/real-world scale, mesh structure, polygon count, UVs, normals, material slots, texture presence/resolution, texture formats, embedded dependencies, animation rig where applicable and LOD availability. Run structural validators and malware-safe file handling. A successful checksum proves file integrity only, not quality.

### Gate 4 — Human art review
Review the actual model in a 3D viewer or Unity, from multiple angles and at intended scale. Check realism, silhouette, proportions, topology defects, texture quality, city fit, visual style, obvious AI-generation defects, interior completeness and suitability for the intended camera distance. Record reviewer, date, decision and reasons. Rejected assets remain rejected; do not auto-promote.

### Gate 5 — Unity import and prefab authoring
Import into the pinned Unity version and approved render pipeline. Configure scale, pivots, transforms, materials/shaders, texture compression, colliders, navigation surfaces, occlusion settings, LODGroup, lightmap settings, interaction anchors and dependencies. Create a prefab with stable GUID/meta files and a documented source-to-prefab mapping. Import errors or missing dependencies fail the gate.

### Gate 6 — Scene assembly and interaction
Place approved prefabs into authored districts. Build complete streetscapes and building shells; where the design requires entry, create real accessible interiors with furnishings and navigation. Wire doors, seats, shops, elevators, transport, activity triggers and other intended interactions to the world systems. A static exterior screenshot does not prove a usable environment.

### Gate 7 — Performance and compatibility
Profile on representative low-, mid- and high-tier Android hardware, plus desktop targets. Measure frame time/FPS, memory, GPU/CPU load, draw calls, triangles, texture memory, load time, network payload and Addressables download size. Validate LOD transitions, occlusion, batching/instancing, texture compression, shader variants, lighting and streaming. Set budgets from measured devices; do not invent a universal polygon budget before profiling.

### Gate 8 — Release candidate and content delivery
Build Addressables with deterministic versioning and remote catalog. Verify dependency closure, hashes, catalog compatibility, download progress, retry/resume, cache behaviour, offline/error handling and rollback to the last known good content version. Publish only to a non-production test location until explicitly approved.

### Gate 9 — City acceptance
A district/city is complete only when its approved brief is implemented, all required content is imported and visually reviewed, buildings/interiors and interactions work, performance targets pass, content delivery is verified, provenance is complete and defects are triaged. The city acceptance report must list evidence and unresolved defects.

## 5. Asset state machine

Allowed states:

`discovered -> source_verified -> downloaded_verified -> technical_review_passed -> art_review_approved -> unity_imported -> prefab_approved -> scene_integrated -> performance_passed -> release_candidate -> published`

A state transition must have evidence. Rejection may occur at any review stage. No script may move an asset directly from discovered/downloaded to approved, imported or published. Re-review is required after material changes to source files, materials, geometry or licence terms.

## 6. Required provenance and evidence

Every asset must have a machine-readable record conforming to `schemas/uceno-asset-manifest.schema.json`. At minimum capture:
- Stable UCENO asset ID, name, asset type, city/district assignment and whether it is a whole building or component.
- Provider, source page, provider asset ID, author, licence identifier/version/URL and attribution text.
- Acquisition timestamp, original filename, file format, byte size and SHA-256.
- Technical measurements and review findings.
- Unity version, render pipeline, source file path, imported asset path, prefab path and stable Unity GUID.
- LOD, material, texture, collider, navigation and interaction evidence as applicable.
- Reviewer identities, approval dates, gate outcomes and CI run/artifact references.
- Addressables group/address, content version and release state after publication.

Never put API keys, service-account credentials, Unity serials, passwords or private signing material in manifests or Git.

## 7. City-level inventory and coverage

Maintain a city inventory with separate counts for:
- Candidate assets discovered.
- Source/licence-verified assets.
- Downloaded and checksum-verified source files.
- Human-approved assets.
- Unity-imported assets.
- Approved prefabs.
- Scene-integrated assets.
- Performance-passed assets.
- Published Addressables content.

Report counts by city and functional category. Deduplicate by source asset identity and checksum. One model that matches multiple city themes must not be counted as multiple unique models. Building components must not count as complete buildings. The existing 108-prefab / nine-city gate remains a current minimum verification target where configured; it is not proof that a city is complete or that the ten-city vision has been delivered.

## 8. Automated checks and CI

CI should run, in order:
1. Manifest schema validation and required-field checks.
2. Source URL, licence record and provenance completeness checks.
3. SHA-256 and file-size verification.
4. GLB/glTF/FBX structural checks and dependency checks.
5. Duplicate detection and whole-building-versus-component classification checks.
6. Unity batch import and Editor validation on a licensed runner.
7. Prefab/scene registry and stable-ID checks.
8. LOD/material/texture/collider/interaction validation.
9. Addressables build and content hash/dependency checks.
10. Performance test suite and report generation where hardware runners exist.

CI may fail a release; it must not manufacture placeholder assets, manifests, prefab files, review approvals or passing measurements. Discovery workflows remain separate from approval and publication workflows.

## 9. Immediate UCENO execution order

1. Preserve and inspect the current acquisition evidence and open content-related PRs; do not overwrite or duplicate their work.
2. Consolidate all existing source candidates into one deduplicated inventory, with each asset's current stage and evidence.
3. Address the coverage gap with additional providers and original commissioned assets, keeping licence and quality standards unchanged.
4. Establish the dedicated licensed Unity workstation/technical artist and verify Unity Editor access.
5. Run the existing SolsticeBay import-only pilot; capture actual import logs, prefab output and visual review evidence.
6. Fix pipeline defects exposed by that pilot before scaling imports across cities.
7. Complete Meridian Prime's first reference district to city acceptance standard, then replicate the proven workflow across the remaining city briefs.
8. Publish only through versioned Addressables after the release gates pass.

## 10. Definition of done

The pipeline is established only when a real candidate can be traced end-to-end from its source and licence record through verified download, human review, Unity import, prefab, scene, performance evidence and Addressables release. Documentation and schema alone are not a completed pipeline implementation. The first successful real-asset pilot is the proof.
