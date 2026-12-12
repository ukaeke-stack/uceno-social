# UCENO Avatar Creation and Personalization — Plan 6

**Status:** In progress — partial source implementation; not complete or runtime-verified  
**Workstream boundary:** Avatar creation, appearance customization, wardrobe, account identity continuity, and avatar presentation. Do not expand into unrelated AI-provider, city, marketplace, or social features.

## Completion definition

A signed-in UCENO user can create or select a humanoid avatar, customize its supported appearance, save it to the UCENO account, and see the same avatar consistently in every supported world and on another device. The avatar must use approved, properly licensed character assets and a compatible rig. Appearance changes must not corrupt another avatar, bypass wardrobe ownership, or silently substitute missing assets.

## Existing implementation found during the Plan 6 audit

The Unity foundation branch already contains:

- `AvatarAppearanceProfile`: per-avatar material-property-block tinting for skin, hair, top, trousers, and shoes. It avoids instantiating materials and only changes semantically named material slots.
- `AvatarCustomizationHud`: five palette categories, local PlayerPrefs persistence, and a basic in-world customization panel.
- `AvatarAppearanceSyncClient`: authenticated account load/save through the world appearance API.
- `db/migrations/026_user_avatar_appearance.sql`: one JSONB appearance record per user, with version and size constraint.
- `app/api/worlds/[worldId]/appearance/route.ts`: authenticated GET/PUT routes with strict five-channel hex-colour validation. The Plan 6 branch now also rejects unexpected envelope fields and rejects serialized request bodies over 4 KiB at the API boundary.
- `AvatarWardrobeCatalog`, `AvatarWardrobeController`, `AvatarWardrobeHud`, and `AvatarWardrobeSyncClient`: catalogue-backed wardrobe slots, owned inventory, equipped selections, Addressables key/version checks, and server synchronization.
- `db/migrations/027_avatar_wardrobe.sql` and `app/api/worlds/[worldId]/wardrobe/route.ts`: account inventory/equipment persistence and server-side ownership/slot validation.
- `WorldGatewayClient` and gateway snapshot work carry the account appearance to remote avatars.
- PR #68 adds facial-expression/viseme animation drivers and a timestamped face-frame scheduler. That work is an adjacent dependency for avatar presentation, not proof of a complete avatar creator.

These are source-level capabilities. They do not establish that the character model has the required blendshapes, that wardrobe prefabs are available, or that the Unity scene/device renders the result correctly.

## Gaps that prevent completion

1. **Creation flow:** a reversible palette-edit session is now wired into the existing customization HUD with preview, undo, redo, reset, confirm, cancel/restore, and conflict-safe cancel/reload behavior. It is not yet a complete first-time avatar creation flow: there is no account-level avatar existence/default-selection contract, no avatar asset selection/spawn lifecycle, and no dedicated onboarding gate before world entry.
2. **Geometry customization:** current appearance persistence is five colour values. It does not yet provide validated body proportions, face shape, eye/nose/mouth/jaw controls, age-neutral stylization controls, or other rig-backed morph parameters.
3. **Hair and accessories:** wardrobe code supports slots, but no complete, visually approved, production wardrobe catalogue or real imported hair/accessory prefab set has been evidenced.
4. **Character asset quality:** the default FBX and parameter file exist on the foundation branch, but the audit has not established photorealistic visual quality, rig compatibility, facial blendshape coverage, animation retargeting quality, licence acceptance, or Android performance.
5. **Cross-world identity:** source paths exist for account persistence and gateway snapshots, but full cross-world and multi-device integration has not been proven with two authenticated sessions.
6. **UI quality/accessibility:** the current palette HUD uses Unity IMGUI and is a basic control surface, not a finished avatar-creation experience. It needs a proper responsive, accessible creator flow with a live preview and clear save/error states.
7. **Validation:** the source checks do not replace Unity Editor compilation, imported-rig inspection, visual review, runtime interaction tests, or physical Android profiling.

## Implementation sequence

### A. Stabilize the existing account contract
- Define a versioned appearance document with explicit schema version, validated colour fields, optional rig-backed morph parameters, and equipped item identifiers.
- Keep server validation allow-listed and bounded; reject unknown keys, NaN/infinite/out-of-range morph values, unsupported schema versions, and oversized payloads.
- Preserve backward compatibility with existing five-colour records.
- Ensure a failed save never reports success or silently loses the pending local selection.
- Test ownership and slot constraints against the real PostgreSQL schema.

### B. Build the actual creator workflow
- First-time users enter a dedicated creator before world entry if no avatar exists.
- Provide live preview, category navigation, reset, randomize, undo/redo, cancel, and explicit save/confirm.
- Separate appearance editing from wardrobe inventory/equipment.
- Support accessible touch targets, keyboard/gamepad navigation where available, safe-area layout, and clear loading/offline/error states.
- Do not ship controls for morphs unless the approved avatar rig actually exposes and validates the corresponding blendshapes/bones.

### C. Complete visual customization
- Add rig-backed face and body morphs only after inspecting the actual imported character rig.
- Add hairstyle and accessory choices through licensed, versioned Addressables prefabs.
- Keep skin/hair/clothing materials physically plausible; colour tinting must not be presented as texture/material replacement.
- Validate clipping, skinning, deformation, hair attachment, animation compatibility, and LOD behavior.

### D. Verify identity continuity
- Load the same account avatar in two worlds and on a second device/session.
- Verify movement snapshots and remote-avatar rendering use the same saved appearance.
- Verify logout/account switching cannot leak the previous account's appearance.
- Verify unavailable or stale wardrobe content fails closed without substituting a different item.

### E. Release evidence
- Unit and API validation for schema, authorization, bounds, versioning, and wardrobe ownership.
- PostgreSQL integration tests for persistence, concurrent saves, and account isolation.
- Unity Editor compilation and rig/import validation.
- Visual acceptance on the target humanoid asset.
- Android device tests for touch UX, memory, frame time, downloads/cache, reconnect, and cross-session identity.
- No Plan 6 completion claim until all applicable evidence is attached and critical/high defects are resolved.

## Dependencies and constraints

- Requires an approved humanoid asset with a documented licence, humanoid rig, facial blendshapes, and usable animation retargeting.
- Unity Editor/workstation access and licensing are still unverified; without them, import, rig inspection, visual QA, and device build verification cannot be completed.
- Addressables content must be versioned and downloaded through the existing delivery system. Do not add large character assets to the startup APK or reduce their visual quality to make the APK smaller.
- Do not create placeholder meshes, fake wardrobe catalogue rows, empty manifests, or source-only tests that claim runtime completion.
- No production migration, deployment, APK build, or purchase of assets is authorized by this work item.

## Current acceptance ledger

| Capability | Status | Evidence boundary |
|---|---|---|
| Five-channel appearance tinting | Source implemented | Unity runtime/visual verification pending |
| Local appearance persistence | Source implemented | Device persistence test pending |
| Account appearance API/schema | Source implemented | Production migration state and PostgreSQL integration recheck pending |
| Wardrobe ownership/equipment | Source implemented | Real catalogue assets and end-to-end runtime test pending |
| Remote avatar appearance snapshots | Source implemented | Two-session runtime verification pending |
| Facial animation foundation | In PR #68 | Source/CI only; real rig and live face-frame validation pending |
| Reversible palette creator session (preview/undo/redo/reset/confirm/cancel) | Source implemented | Unity compile, interaction and device tests pending |\n| First-time avatar onboarding, asset selection and default-avatar lifecycle | Not implemented | Requires account contract, approved avatar assets and world-entry integration |
| Face/body geometry morphs | Not implemented/verified | Requires actual rig capability inspection |
| Approved hairstyles/accessories catalogue | Not verified | Requires licensed imported prefabs and visual approval |
| Cross-world/multi-device identity | Not verified | Requires integrated runtime test |
| Plan 6 overall | **IN PROGRESS** | Not eligible for completion |

## Rig capability inspection — source audit update

The foundation branch contains a real FBX file at `Assets/UCENO/Characters/Imported/UCENO_Default_Avatar.fbx` (GitHub reports 24,415,596 bytes), plus `uceno_default_avatar.params.json`. The parameter file specifies generator settings for age, muscle, weight, height, proportions, face shapes, speech shapes, eyes, hair, outfit and accessories. The `FreeAssetModelPostprocessor` also explicitly configures character imports as Unity Humanoid, creates the Avatar from the model, and enables blendshape import. This confirms the intended import configuration, not the actual imported FBX's resulting channel inventory or visual quality.

**Important distinction:** these are generator/export parameters. They do not prove that the committed FBX contains corresponding runtime morph targets, facial blendshapes, or adjustable bones. The binary FBX has not been imported and inspected in Unity during this session.

The existing `AvatarRigCompatibilityValidator` verifies a valid Humanoid skeleton and reports a limited set of facial channels, but it does not export a complete machine-readable inventory of every blendshape, renderer, mapped bone, triangle count, and animation clip.

### Engineering change added in this update

Added `AvatarRigCapabilityManifestExporter.cs` under the Unity Editor tools. It adds the menu action:

`UCENO > Avatar > Export Rig Capability Manifest`

When run inside the Unity Editor after importing the project, it reads the actual FBX import and writes:

`Assets/UCENO/Characters/Generated/uceno_default_avatar.rig-capabilities.json`

The report records:
- Humanoid Avatar validity and mapped HumanBodyBones.
- Skinned renderer and mesh names.
- Vertex and triangle counts.
- Every observed blendshape name per renderer.
- Observed animation clip names.
- Detected blink, eye-look, expression, jaw/mouth and speech-viseme channel candidates.

The exporter is deliberately observational: it does not invent missing channels or infer runtime morph support from the generator parameter JSON. The name-based classifications are candidates that still require manual mapping and visual verification.

**Validation status:** the Editor tool has been committed to the PR branch, but it has not been compiled or executed in Unity. No capability manifest has been generated yet. The FBX must not be accepted as production-ready based on this source change.

## Appearance API concurrency protection — source change in this update

The appearance save contract now carries the version returned by GET as `expectedVersion`. The server performs a compare-and-swap write: a first insert at version 0 uses a unique-key-safe `INSERT ... ON CONFLICT DO NOTHING`; later saves use an `UPDATE ... WHERE version = expectedVersion`. This keeps concurrent first-time creation safe as well as concurrent edits. A stale or competing save receives HTTP 409 and the current account version instead of silently overwriting another device's changes.

The API returns the database BIGINT version as decimal text, avoiding JSON integer precision/coercion differences across JavaScript and Unity. The Unity client parses that value into a checked 64-bit integer.

The Unity sync client now:
- Loads and retains the account appearance version.
- Includes that version in each save request and advances it only after a successful save response.
- Stops queued saves after a 409 conflict instead of retrying with stale state.
- Retains local palette changes before account loading completes, then syncs those edits after the account version is known.
- Retries transient network/server failures after a delay, while keeping the local palette persisted on-device.
- Exposes save/load status and an explicit reload action; the customization HUD tells the user another session changed the appearance and offers to reload the account copy.
- Uses distinct save labels for device-only and account-backed sessions.

The payload parser now requires exactly two envelope fields: the existing five-colour `appearance` object and a non-negative safe-integer `expectedVersion`. The focused Node test suite has been extended to reject missing, negative, fractional, unsafe, and string versions, in addition to its existing size/JSON/colour validation cases. The world-gateway CI web-build job now invokes `npm run test:unit` so these tests are part of PR validation.

**Compatibility note:** the API request contract is now intentionally stricter. All in-repository appearance writes found in this workstream use the Unity sync client updated in the same PR. Any external or older client still sending only `{ appearance }` must be upgraded before this change is deployed.

**Validation boundary (updated 2026-12-04):** eight focused parser test cases are present under `scripts/tests/avatar-appearance-payload.test.mjs` and run through `npm run test:unit`. The corrected CI workflow builds generated `runtime/world-gateway/dist` modules before the full unit suite. Commit `74d9031bfdc10bd3b973e38c4425c039357b46bc` passed the focused API/utility tests, the web application build, Unity source validation, the world-entry source contract, gateway build, PostgreSQL fencing and real-process failover. The PostgreSQL integration suite reported 140 passed and 0 failed; the avatar appearance compare-and-swap test passed, covering concurrent first creation, competing edits, stale-write rejection and account isolation. These are repository/CI results, not proof of Unity runtime behavior. The Unity C# changes still require Unity 6000.3 compilation, imported-rig inspection, visual validation and Android device testing. No production database, migration, deployment or APK build was touched.

## Reversible creator session — source implementation update

Added `AvatarCreatorSession.cs` and wired it into `AvatarCustomizationHud`. The existing palette controls now operate as a reversible editing transaction:

- Opening the customization panel captures the current palette as the session baseline.
- Swatch changes update the live preview without immediately persisting each intermediate state.
- Undo and redo navigate a bounded 50-entry history; reset returns to the supported default palette.
- Confirm commits the selected palette through the existing local persistence and account-sync path.
- Cancel, closing the panel, or pressing the close shortcut restores the original palette without saving the preview.
- If the account API reports a concurrent-save conflict, further preview edits and confirmation are blocked; the user must cancel the preview and explicitly reload the account appearance.

This is a real improvement to the existing palette creator, not a claim that the complete avatar creation system is finished. It does not create/spawn a character, choose an avatar asset, support rig-backed geometry morphs, or define an account-level default avatar. The current UI remains Unity IMGUI and has not been compiled or run in Unity 6000.3. The new C# code is source-only until Unity Editor and Android runtime validation are available.

## Updated next engineering task

Run the exporter in Unity 6000.3 when Editor/workstation access is available, inspect the generated report, then build a rig-specific allow-listed morph/viseme mapping. Only after that should we implement body/face morph sliders and wire them into the account appearance API. Until then, keep unsupported morph controls out of the UI.


## 2026-12-04 19:52 UTC — creator-session CI recheck

- Latest PR #74 head at inspection: `6d14ac99a78f1fc15bc75fdf3b6a374f2261521f`.
- The preceding spatial source-contract failure was traced to a stale assertion requiring the removed literal label `SAVE LOOK ON THIS DEVICE`. The current HUD uses the creator-session flow and exposes `CONFIRM LOOK`, `CANCEL AND RESTORE`, undo/redo/reset, and account conflict/reload behavior. Updated the contract to check those current workflow markers plus the creator-session begin/commit wiring. This avoids changing runtime UI merely to satisfy an obsolete text assertion.
- Fresh CI on the corrected head completed successfully for UCENO World Gateway Tests (run 1951), World Entry Gateway Source Contract (run 145), World Gateway Activity Tests (run 2046), and UCENO World Gateway and Unity Client (run 2846). These results verify repository tests/source contracts and gateway/client build jobs only; they do not compile Unity C# in the Editor or prove visual/runtime/device behavior.
- PR #74 remains open, draft and unmerged. GitHub reports mergeable, but the branch comparison remains diverged: 49 commits ahead and 7 behind `feature/uceno-unity-foundation`. Do not treat the mergeable flag as proof that the seven base-only commits have been reconciled. Inspect the actual changed files/semantics from those base-only commits and merge/rebase the current base before any merge decision; then rerun all required checks on the resulting head.
- The avatar creation lifecycle is still not implemented: no account-level avatar existence/default-selection contract, no asset selection/spawn flow, and no dedicated first-time creator gate before world entry. Rig-backed morphs, approved hair/accessory assets, two-session cross-world identity testing, Unity Editor compilation, and Android device testing remain outstanding.
- No migration, production deployment, Unity build, Addressables publication, or APK build was performed.

### Next engineering action

Implement the account-level avatar identity/default-selection contract only after reconciling the branch's seven base-only commits and reviewing the current world-entry/session APIs and migration sequence. Keep this additive and backward-compatible with existing five-channel appearance rows; do not infer avatar existence from an appearance row alone, because appearance is not an avatar asset/identity record.

## 2026-12-04 — dependency reconciliation and identity-contract gate

- Rechecked the branch comparison against `feature/uceno-unity-foundation`. The Plan 6 branch is 50 commits ahead and 7 behind. The seven base-only commits were inspected individually: all seven are city acquisition/geometry audit and requirement-ledger documentation commits. They do not change avatar APIs, avatar migrations, world-session authentication, or Unity avatar code. They still need to be incorporated before merge; this branch remains unmerged and no merge was attempted.
- Re-read the actual account appearance migration, wardrobe migration, appearance API, and world-client session helper. Appearance is a per-user appearance document, not an avatar identity record. The wardrobe catalogue is intentionally empty/disabled until genuine licensed prefabs are imported and reviewed. The session helper authenticates a user within a requested world context; it does not establish that an avatar asset has been selected or provisioned.
- The migration directory currently ends at `039_virtual_world_entry_context.sql`. There is no account-avatar identity/default-selection table or avatar asset catalogue in the inspected schema. Adding an identity API that accepts arbitrary asset keys now would allow clients to persist references to assets that are neither catalogued nor approved. Adding a fixed default asset key would also be unsupported: the FBX has not been imported, inspected, licensed/approved, or proven to spawn correctly.
- **Engineering decision:** do not create an account-avatar record or world-entry gate that points to an unverified asset. The safe next prerequisite is an approved, imported humanoid asset with a stable Addressables key/version and verified Humanoid rig. Once that evidence exists, implement the identity/default-selection table and authenticated API additively, with the asset key constrained by a server-managed enabled catalogue; then wire first-time creator onboarding into world entry.
- No migration, production deployment, Unity import/build, Addressables publication, APK build, or PR merge was performed. Plan 6 remains **IN PROGRESS**. The source-only palette/wardrobe implementation does not satisfy first-time avatar creation or identity continuity.

## 2026-12-04 — humanoid source provenance and import-stability audit

- Located and read `Assets/UCENO/Documentation/Ara3DGen/ASSETS_LICENSE.txt`. It states that the base mesh, morph targets, skeleton, skins, eyes, brows, lashes, hair, clothes and proxy meshes derive from MakeHuman and were released under CC0 1.0 in September 2020 by Data Collection AB, Joel Palmius and Jonas Hauquier. It also states Ara 3D Gen exports may be used commercially and non-commercially without attribution. This is useful provenance evidence for the source asset, but is not a substitute for checking the exact exported FBX contents and any separately sourced components.
- The same license notice describes CMU Graphics Lab motion-capture animations as free for commercial use but not for direct resale, and specifies an acknowledgement. That condition must be carried into product credits/documentation if UCENO distributes those CMU-derived clips; do not treat the character CC0 notice as removing the animation attribution condition.
- The checked-in default FBX is 24,415,596 bytes. Its parameter JSON requests medium detail, a game rig, face bones, face shapes, speech shapes and animations. These are generator settings, not measured polygon/texture quality or proof of the exported FBX's blendshape/bone inventory.
- The repository tree contains no committed `UCENO_Default_Avatar.fbx.meta` alongside the FBX. Unity will create import metadata on import; until that metadata and an explicit stable Addressables address/asset version are committed and verified, the FBX is not ready to serve as a durable production avatar catalogue entry. Do not key account identity to a transient generated GUID.
- The Editor postprocessor configures Humanoid import, blendshape import, mesh optimization and medium mesh compression. It is source configuration only; no Unity import result, rig manifest, material/texture inventory, Android memory profile, or visual review exists yet.
- **Updated asset gate:** provenance is documented, but import identity, actual rig capabilities, final visual quality, textures/materials, prefab/spawn setup, and Addressables stability remain unverified. The approved-asset gate is therefore still blocked; no default avatar identity record should be provisioned yet.


## 2026-12-04 20:03 UTC — latest-head CI and asset-tree recheck

- Re-read the exact PR head `b93657c373a4f6ceb15ff826130e27a481b370c8` and its recursive Git tree.
- Correction to the earlier 19:52 status: four pull-request workflow runs are now associated with this exact latest head, and all completed successfully: UCENO World Entry Gateway Source Contract (run 150), UCENO World Gateway Tests, World Gateway Activity Tests, and UCENO World Gateway and Unity Client. These are repository/gateway/client checks; they do not compile the Unity project in the Editor, import the FBX, or test the avatar on Android.
- The recursive tree confirms the default FBX exists, but there is still no committed adjacent `UCENO_Default_Avatar.fbx.meta`. It also contains no avatar prefab under the imported character directory and no imported avatar prefab or stable avatar Addressables entry evidenced by the inspected paths. The parameter JSON remains configuration intent, not an actual capability report.
- Current PR head is `b93657c373a4f6ceb15ff826130e27a481b370c8`; PR #74 is open, draft, unmerged, and GitHub currently reports mergeable. The current branch comparison is 52 ahead / 0 behind the recorded base SHA. Mergeability does not satisfy the missing Unity asset/runtime gates.
- The earlier 19:52 paragraph saying no workflow runs existed for the latest head is superseded by this recheck. The earlier 19:52 branch-divergence note is also superseded by the current 52-ahead / 0-behind comparison.
- No migration, deployment, Unity Editor build/import, Addressables publication, or APK build was performed.

**Next dependency:** obtain a Unity 6000.3 Editor/workstation session to import the existing FBX, commit Unity-generated metadata, export and review the actual rig capability manifest, then create and verify a spawnable prefab and stable Addressables entry. Only after that evidence should the account avatar identity/catalogue contract be implemented. Until then, do not add unsupported morph controls or bind user identity to a guessed asset key.


## 2026-12-04 — full Unity asset-tree and branch ancestry recheck

- Inspected the complete, non-truncated recursive Git tree at head `76d2c57da790860946a653e8569e57fea4a0855e` (682 entries).
- The Unity project tree contains **zero committed `.prefab` files** and no Addressables settings/group/asset-entry files. The only Addressables-related repository path found is the publishing/device-QA documentation. This means there is currently no checked-in avatar prefab or concrete Addressables asset entry to verify; this is broader than the earlier missing-avatar-prefab finding.
- The default FBX remains the only imported character model visible in the tree. Its adjacent `.meta` file remains absent. The avatar animation imported directory contains only its README; no imported animation clips were found in that directory.
- Rechecked ancestry through GitHub's raw compare endpoint using the exact PR head and base SHAs: 53 commits ahead, 0 behind, with the base SHA itself as merge base. This supersedes the earlier connector comparison that reported nine commits behind; the raw compare result is authoritative for this check. No base-only commits remain to reconcile at this exact comparison.
- At this check, two of four latest-head workflows had completed successfully (World Entry Gateway Source Contract and World Gateway Activity Tests); UCENO World Gateway Tests and UCENO World Gateway and Unity Client were still running. Recheck those runs before claiming a complete CI pass.
- The PR remains open and draft. GitHub's mergeable value was temporarily null during this refresh; no merge was attempted.
- No Unity import, prefab creation, Addressables configuration, migration, production deployment, or APK build was performed.

**Plan 6 asset gate remains blocked.** The next actual Unity-side deliverables are: import the FBX and commit its generated metadata; review the observed rig manifest and mesh/material/texture inventory; create a spawnable prefab with a stable Addressables entry; then run Unity 6000.3 and Android device validation. Do not fabricate prefab, metadata, GUID, animation, or Addressables records in source control to make repository checks pass.


## 2026-12-04 — rig manifest accuracy correction

- Code review found that `availableHumanBodyBones` was populated from every `HumanBodyBones` enum value, including bones not mapped by the imported avatar. That could mislead downstream creator UI or acceptance checks into treating unsupported bones as available.
- Corrected the exporter to populate that field only from the avatar's observed mapped-bone list. The separate `humanoidBones` field remains the same observed list.
- This is a source-level correctness fix only. It has not been compiled or executed in Unity; the generated manifest still does not exist until the FBX is imported and the Editor menu is run.
- No runtime, device, prefab or Addressables gate is closed by this change.


## 2026-12-04 — account wardrobe restore now enforces server asset identity

- Source review found an inconsistency between interactive equip and account restore. Interactive equip checked the server-returned `prefabKey` and `assetVersion` against the local Addressables catalogue, but initial account restore called the controller's legacy `ApplyEquipped` path, which could use a local Resources fallback and did not compare the server asset identity.
- Changed account restore to clear the previous local outfit, resolve each equipped item against the authenticated account's owned inventory, require a non-empty server prefab key and positive asset version, then call the same version/key-checked Addressables path used by interactive equip.
- If the account response lacks matching owned-item metadata, the client now refuses to render that selection rather than guessing a local asset.
- This closes a source-level trust/consistency gap. It does not establish that any real wardrobe prefab exists, that Addressables are configured/published, or that the C# compiles/runs in Unity. Those gates remain blocked.


## 2026-12-04 21:30 UTC — wardrobe API payload hardening

- Found that the authenticated wardrobe PUT route called `request.json()` directly, unlike the appearance route, which reads at most 4 KiB. The wardrobe route therefore had no application-level bound on the request stream and accepted extra top-level envelope fields.
- Added `lib/avatar-wardrobe-payload.js` and its TypeScript declaration. The parser rejects a declared body over 4 KiB before reading, enforces the same limit while streaming when Content-Length is absent or inaccurate, decodes UTF-8 strictly, rejects malformed JSON, requires exactly one top-level `equipped` field, and validates the six supported slots and item-id format. Explicit `null` remains supported for unequipping.
- Updated the authenticated wardrobe PUT route to use the bounded parser before any database work. The existing server-side inventory ownership, enabled-catalogue and slot checks remain authoritative; payload validation does not grant ownership.
- Added six focused Node tests covering valid selections/unequip, unknown fields and slots, invalid identifiers, empty/oversized slot maps, declared and streamed size limits, malformed JSON and invalid UTF-8.
- Local Node validation of the parser logic passed 6/6 cases. This was a focused parser harness, not a full repository test run. GitHub Actions was triggered for the resulting PR head; at the time of this note, three jobs were still running and two source-contract jobs had passed.
- Latest source commit at note creation: `2435187de59f4832118d89d9310ee6c9b38be9e0`. PR #74 remains open, draft and unmerged. No merge, migration, deployment, Unity build/import, Addressables publication or APK build was performed.
- This closes an API request-size/shape validation gap only. It does not close the missing genuine wardrobe prefab catalogue, Unity runtime, cross-world identity or Android device acceptance gates.


## 2026-12-05 — database-level wardrobe slot integrity

- The wardrobe PUT API already checks that an owned, enabled catalogue item belongs to the requested slot. The database schema, however, only constrained the equipped row's slot to the allowed slot names and its item to the user's inventory. A different future writer could therefore persist an owned item under the wrong slot while bypassing the API.
- Added migration `040_avatar_wardrobe_slot_integrity.sql`: a unique catalogue key on `(item_id, slot)` and a composite foreign key from equipped `(item_id, slot)` to that catalogue pair.
- The new foreign key is `NOT VALID` so pre-existing data does not unexpectedly block the migration. PostgreSQL still enforces the constraint for new inserts and updates. Existing rows must be audited and the constraint validated before claiming historical data integrity.
- This migration is committed as source only. It has **not** been applied to any database. Before applying it, inspect existing equipped rows for slot/catalogue mismatches; repair only with an explicit data-correction decision, then validate the constraint.
- This strengthens the database invariant but does not complete Plan 6 or unblock the genuine Unity asset/runtime gates.


## 2026-12-05 — wardrobe slot-integrity preflight

- Added read-only SQL preflight at `db/audits/040_avatar_wardrobe_slot_integrity_preflight.sql`.
- The audit reports total equipped rows, missing catalogue references and slot mismatches, then lists any offending rows for manual review.
- The audit does not modify production data. Migration 040 remains unapplied; do not apply it until the target database has been checked and any mismatch repair is explicitly reviewed.
- If the detail query returns zero rows after migration 040 is applied, validate the historical constraint with the documented `ALTER TABLE ... VALIDATE CONSTRAINT` statement.
- This adds a safer operational path for the wardrobe database invariant. It does not close avatar identity/default selection, approved asset catalogue, Unity import/runtime, or cross-device acceptance.


## 2026-12-05 — account-level avatar identity contract

Implemented the first server-side identity-selection slice on the Plan 6 branch:

- Added migration `041_account_avatar_identity.sql` with an approved-character catalogue and one default character identity per UCENO user.
- The catalogue is deliberately empty and characters are disabled by default. A character becomes selectable only after the release process inserts and enables a reviewed, licensed, imported asset with a real Addressables key and rig profile. No placeholder catalogue rows were seeded.
- Added authenticated `GET/PUT /api/worlds/[worldId]/avatar-identity`. The world route is an authentication boundary; the selected identity is stored by UCENO account, not by world.
- GET returns the account's current enabled character and up to 100 enabled character choices. PUT only accepts an enabled catalogue character.
- Saves use optimistic version checks; concurrent stale writes return HTTP 409. Invalid or disabled character IDs return HTTP 422. Payloads are strict, UTF-8 validated, and limited to 1 KiB.
- Added parser tests for valid first selection, subsequent versioned selection, unknown fields, invalid IDs, unsafe versions, oversized streams, malformed JSON, and invalid UTF-8.

Operational boundaries:
- Migration 041 has been committed but has NOT been applied to production.
- No character is selectable until the approved catalogue is populated after genuine asset import and review.
- This slice establishes persistence and API contract only. Unity client integration, first-time onboarding UI, avatar spawning, cross-world/two-device acceptance, rig validation, and Android runtime tests remain open.


### Follow-up hardening — disabled character visibility

The account identity GET now preserves the stored character ID even if that catalogue entry is later disabled. It marks the character unavailable instead of returning a misleading empty identity. This avoids silently erasing the account's selected-avatar reference during asset withdrawal; the client can present an explicit unavailable-asset recovery path.

### Validation record

- The new identity payload parser was exercised in an isolated Node.js test run: 6 tests passed, 0 failed.
- This was a focused parser test, not a full repository test suite or GitHub Actions run.
- GitHub Actions did not return runs for the latest commits at the time of inspection.
- The API route and SQL migration have not been exercised against a live database. Migration 041 remains unapplied.

## 2026-12-06 — current-head source validation and merge gate recheck

- Re-read PR #74 and checked the exact current head `8b666ba922665b77de2e7c075b38628b38b63252`. The PR is still open, draft and unmerged. GitHub reports it as mergeable/clean, but that is not an acceptance decision.
- All five pull-request workflows associated with this exact head completed successfully: UCENO Humanoid Animation Source Contract, UCENO World Entry Gateway Source Contract, UCENO World Gateway Tests, World Gateway Activity Tests, and UCENO World Gateway and Unity Client. This confirms those configured checks passed on this head; it does not establish a full Next.js production build, Unity Editor compilation/import, avatar prefab spawn, Addressables delivery, or Android runtime acceptance.
- The current compare against `feature/uceno-unity-foundation` reports 78 commits ahead and 16 behind (diverged), with merge base `f62e183ebe05d97c8477483fed12bf81461d9627`. The base branch has moved since the last recorded comparison. Reconcile and review those 16 base-only commits before merge; do not infer that GitHub's mergeable flag means the branch history is clean.
- The recursive Unity tree still contains the source FBX and avatar scripts, but no committed `.prefab` files and no Addressables settings/group/entry files. The FBX import metadata and actual Unity-generated rig capability manifest are also absent. There is no verified spawnable character asset to wire into a production character selector.
- The branch's `eslint.config.mjs` spreads `eslint-config-next/core-web-vitals.js` and `eslint-config-next/typescript.js`. A prior web-build log reported `nextVitals is not iterable`; this configuration issue has not been independently reproduced or fixed in this pass. The five successful workflows above should not be represented as proof that the full web build or lint command succeeds.
- Migration 040 and migration 041 remain source-only; neither was applied to production. No database mutation, deployment, Addressables publication, Unity Editor build/import, or APK build was performed.

**Plan 6 status: IN PROGRESS.** Server-side payload and account-identity contracts are implemented and current configured PR workflows pass. Remaining release gates include base-branch reconciliation, full web build/lint verification, actual Unity FBX import and rig report, prefab and stable Addressables entry creation, runtime character selection/spawn lifecycle, account onboarding, cross-world/two-device tests, and Android device validation. Do not merge or mark complete until these are evidenced.

## 2026-12-06 — account identity client and build-gate correction

- Added `AvatarIdentitySyncClient.cs` to the Unity project. It calls the authenticated account-level GET/PUT identity endpoint, reads the enabled server catalogue, rejects selectable entries without a character ID, Addressables key, positive asset version and rig profile, and uses the server's optimistic identity version for saves.
- The client handles HTTP 409 as a cross-session conflict and requires an explicit reload before another save. It preserves an unavailable stored character ID as a recovery state. It does not write bearer tokens to disk and does not invent a local Resources/prefab fallback.
- Important boundary: this is the account identity transport and selection contract only. It does not yet load or spawn the selected character. No prefab or Addressables group/entry is committed, so connecting a selection to a fake or guessed asset remains prohibited.
- Added a focused Node source-contract test for the Unity identity client and exposed it as `test:avatar-client-contract`.
- Diagnosed the previous ESLint failure precisely: the Next.js 15.2 `core-web-vitals.js` and `typescript.js` exports are legacy config objects, not iterable flat-config arrays. Replaced the invalid spread with ESLint's `FlatCompat` conversion and declared `@eslint/eslintrc` directly.
- A first whole-repository lint run then executed successfully but exposed 38 existing lint errors and 39 warnings across unrelated Social, moderation, profile, world gateway and legacy files. Rather than hiding those failures or broadening this avatar task into unrelated refactors, the avatar CI gate now runs a focused lint command against the new identity route/parser/tests plus the dedicated identity-client contract test. The general `npm run lint` remains available and still reports repository-wide debt.
- Updated CI triggers so the avatar branch receives push/PR checks, including scoped lint, the avatar client contract test, the production web build and Android shell job. The latest head `678ddcacf822eae187ea4417a3840c79de87238b` has new workflows queued; no success is claimed until they complete.
- Opened synchronization PR #90 to bring the target branch's incoming world-gateway, district lease/reconnect, saved-location validation and city-audit changes into this avatar branch. The synchronization PR is not merged. Branch comparison currently reports 89 commits ahead and 17 behind, and PR #90's mergeability/check state is still being recomputed. Do not merge either PR until the sync PR and its checks are reviewed.
- PR #74 remains open, draft and unmerged. Migrations 040 and 041 remain unapplied. No production database mutation, deployment, Unity Editor import/compile, Addressables publication or APK build occurred.

**Plan 6 remains IN PROGRESS.** The account identity API now has a Unity-side transport client, but actual avatar instantiation, first-time creator onboarding, rig/prefab acceptance, Addressables delivery, cross-world/device verification and Android runtime acceptance remain open.


## 2026-12-06 — first-time account identity onboarding wiring

- Wired `AvatarCustomizationHud` to initialize `AvatarIdentitySyncClient` from the authenticated `WorldSessionClient` and load the account-scoped identity when the avatar customization component starts.
- The creator panel now distinguishes loading, no selected character, unavailable saved character, and a loaded account character. This prevents a missing catalogue from being presented as a successful default avatar.
- Added `avatar-identity-onboarding-contract.test.mjs` to cover initialization, load invocation, empty-catalogue onboarding state, unavailable-character recovery state, and refusal to use local prefab fallbacks.
- Expanded `test:avatar-client-contract` to run both the identity transport and onboarding contract tests.
- Source changes committed through `9ddacb85d18bc567be3569e3dea2bd6e6ac6c009`. This is not yet CI-validated; the latest head has not returned workflow runs at the time of this update.
- The UI intentionally does not offer a character picker or spawn action while the approved catalogue is empty and no verified Addressables prefab exists. Do not seed placeholder characters or invent asset references.
- PR #74 remains draft and unmerged. The latest GitHub mergeability result is false; investigate the base-branch divergence/check state before any merge decision.
- No production migration, deployment, Unity Editor compilation/import, prefab creation, Addressables publication, or APK build was performed.

**Next:** verify the latest focused tests and CI on the new head; then reconcile the PR base branch and continue the real asset/import/spawn gate when a Unity Editor workstation and approved character assets are available.


## 2026-12-07 — account identity session-readiness retry

- A lifecycle review found that the avatar HUD can initialize before the world-entry code has been redeemed. In that order, the initial identity GET has no authenticated session and the previous implementation did not retry automatically.
- Added an explicit `HasLoaded` state to the identity client. Opening the customization panel retries the GET when the first attempt did not complete and no request is already in flight; the panel surfaces the current sign-in/load status instead of implying an empty catalogue is the final account state.
- Added a source-contract assertion for the late-authentication retry path.
- This is a bounded retry tied to a real user opening the creator, not background polling. It avoids a timer and does not alter identity persistence or asset selection rules.
- Current PR head validation found the focused avatar lint/client-contract checks passing, but the full Next.js build failed in unrelated existing Social UI files (including explicit `any` lint violations and invalid anchor/entity JSX in legacy pages). The gateway build and its fencing/failover tests passed; the Unity source-validation job passed. Do not claim the full CI suite is green.
- PR #74 is still open and draft. The live compare reports 96 commits ahead and 17 behind its base branch, even though GitHub currently reports mergeable. Reconcile incoming base changes before any merge; do not treat the mergeable flag as approval.
- No migration, production deployment, Unity Editor compilation/import, prefab creation, Addressables publication, or APK build was performed.

**Plan 6 remains IN PROGRESS.** The late-authentication retry is source-level only; the next engineering work should continue against verified current-head tests and the real imported-asset/Addressables gates, not invent catalogue entries or prefabs.


## 2026-12-07 — stale identity state and current CI gate

- Rechecked PR #74 at head `3864886f09f58a66a1e2f26f603c1a191ff76dc6`. The focused avatar lint and avatar identity client-contract test steps passed on that head.
- The full web build failed because repository-wide lint still reports existing errors across unrelated Social pages, including many explicit `any` violations and two errors in `app/world-entry/page.tsx`. The avatar-scoped lint/test steps passed before the build failure. This is a repository build blocker, not evidence that avatar Unity code compiles.
- Gateway build plus PostgreSQL fencing/failover tests passed. Unity source validation passed. The Android shell job was still compiling its debug APK at the time of inspection; no APK result is claimed.
- Code review found that a repeat identity load could leave `HasLoaded` true from a previous successful response while the next refresh was in progress or failed. Updated `Load` to clear that flag and show loading status before starting the request; added a source-contract assertion.
- The new stale-state correction and its test are commits `c11e0de6c7fbdad13d2962eaccd4f0f7b75c58a9` and `60978b592e0f4392608eb0bc2098b569f7a549e9`. They have not yet received fresh CI validation.
- PR #74 is open, draft and unmerged. It currently reports mergeable, but the branch comparison is still diverged: 100 commits ahead and 17 behind, with the base branch advanced to `bcb987729dd4dff73b79c27156199740b17fd537`. PR #90, intended to synchronize the 17 incoming commits, is open and currently not mergeable. Do not merge either PR until the synchronization conflict is resolved and reviewed.
- No production migration, deployment, Unity Editor compilation/import, prefab creation, Addressables publication, or production APK build occurred.

**Plan 6 remains IN PROGRESS.** The next code gate is fresh CI on the latest avatar head; the independent integration gate is resolving PR #90's branch conflict. The Unity asset gate remains blocked by the absence of a verified imported prefab and Addressables entry.

## 2026-12-07 — malformed identity response recovery
- The Unity identity client now catches JSON deserialization failures for both identity GET and selection PUT responses.
- Failed deserialization returns a visible error state and clears the corresponding loading/saving flag, preventing a malformed or unexpected API response from leaving the creator permanently busy.
- Added a source-contract regression test for both failure paths.
- Commit: `d8a093cedca5a782333f492f2391108828477bb8` (client); `7902b710b1217e1de67bd3b767dd69c0d63cf744` (test).
- CI for these commits is pending. This is source-level hardening only; it does not establish Unity compilation or runtime behavior.


## 2026-12-07 — fresh current-head CI and blocker isolation

- Rechecked PR #74 at exact head `3031ae44e3e3c097afa563bc497d11ceb693b7dd`. PR #74 remains open, draft and unmerged. Its compare against `feature/uceno-unity-foundation` is diverged: 106 commits ahead and 17 behind; merge base `f62e183ebe05d97c8477483fed12bf81461d9627`. GitHub's mergeable flag is not a substitute for reviewing and reconciling the incoming commits.
- Fresh workflow results attached to this exact head: World Gateway Activity Tests, Humanoid Animation Source Contract, World Entry Gateway Source Contract and World Gateway Tests passed. In the World Gateway and Unity Client workflow, gateway build, PostgreSQL fencing/failover tests and Unity source validation passed, but the web-app build failed. In UCENO CI, Android shell debug APK compilation and artifact upload passed, but the general web build failed. The Android shell artifact is not a Unity virtual-world APK and does not validate avatar runtime behavior.
- Retrieved the failing build logs. They identify 34 ESLint errors in existing Social UI source: explicit `any` usages in moderation-related pages, `app/calls/page.tsx` and `app/page.tsx`; a `prefer-const` error in `app/page.tsx`; invalid root-navigation anchors in calls and world-entry pages; and an unescaped apostrophe in `app/world-entry/page.tsx`. Avatar-scoped lint and identity client-contract tests passed before the full build step failed.
- Scope decision: do not suppress repository lint rules or refactor unrelated Social pages merely to make this avatar PR green. Track the full build failure as a shared repository release blocker and resolve it through a separately reviewed CI/technical-debt change, while retaining the strict avatar-specific checks.
- The current Plan 6 source does provide an account-level selection API/client, but it still has no verified imported character prefab or stable Addressables entry; therefore no selection-to-spawn wiring can be safely completed yet. Do not create a fake catalogue entry or fallback prefab.
- The current PR comparison still shows 17 incoming base commits. PR #90 remains the synchronization path to inspect; no merge/rebase was attempted in this update.
- Migrations 040 and 041 remain source-only and unapplied. No production database mutation, deployment, Unity Editor compilation/import, rig manifest generation, Addressables publication, or production APK build occurred.

**Plan 6 remains IN PROGRESS.** Current avatar-specific checks and Unity source validation pass, but the full web build is blocked by existing Social UI lint errors; branch synchronization and genuine character asset/import/spawn/runtime acceptance remain open.


## 2026-12-07 — exact-head CI recheck after documentation commit

- Rechecked the documentation branch at commit `66e123a0fd80c4338ee5529a6dff5759c52e3f3a`. Its push-triggered UCENO CI run is `47888370215` (run 335).
- The Android shell job completed successfully, including Capacitor Android project generation, native plugin setup, debug APK compilation and artifact upload. This is the UCENO Social Android shell only; it is not the Unity Virtual World APK and does not verify avatar rendering, rigging, Addressables or device runtime.
- The build job passed `npm run lint:avatar` and `npm run test:avatar-client-contract`, then failed at `npm run build`. The production smoke-test steps were skipped because the build did not succeed.
- The log confirms the remaining full-build failure is repository-wide lint debt in existing Social UI code, notably explicit `any` types in `app/calls/page.tsx` and `app/page.tsx`, a `prefer-const` violation in `app/page.tsx`, invalid root-navigation anchors in calls/world-entry pages, and an unescaped apostrophe in `app/world-entry/page.tsx`. The avatar-scoped lint and client-contract tests passed.
- PR #74 remains open/draft/unmerged. PR #90 remains the branch synchronization path for incoming gateway/city-audit commits; no merge or rebase was performed in this pass. The exact current branch comparison and PR #90 mergeability still require fresh reconciliation before merge.
- No genuine Unity humanoid prefab, imported rig report, Addressables entry, selection-to-spawn runtime, or cross-device acceptance evidence was added. The user still needs a Unity Editor workstation/license and approved character assets for those gates.
- No production database migration, deployment, Addressables publication, or Unity Virtual World APK build occurred.

**Decision:** retain the strict avatar-specific checks; do not weaken lint rules or fold unrelated Social UI refactors into Plan 6. Keep the PR draft. The next safe code task is the independently reviewed repository lint remediation, while Plan 6's actual character-instantiation work remains asset/Unity-workstation blocked.


## 2026-12-07 — shared build-fix follow-up and latest avatar head

- Rechecked PR #74 at head `62927b0f4e4315f300a8f64f8fcfde5ac80bcd43`. It remains open, draft and unmerged. The live comparison against `feature/uceno-unity-foundation` is 108 commits ahead and 17 behind, with merge base `f62e183ebe05d97c8477483fed12bf81461d9627`. Do not merge based only on GitHub's mergeable flag.
- Exact-head workflow results: Humanoid Animation Source Contract, World Entry Gateway Source Contract, World Gateway Tests and World Gateway Activity Tests passed. Gateway build and Unity source validation passed. The full web-app build failed at `npm run build`; UCENO CI's Android Social shell job compiled and uploaded a debug APK, but the web build failed and production smoke checks did not run. This is not a Unity Virtual World APK or runtime validation.
- The full-build log still reports explicit `any` errors and a `prefer-const` error in `app/page.tsx`. The log also reports a root-navigation anchor and unescaped JSX apostrophe in `app/world-entry/page.tsx`; these were addressed on separate PR #96, not in the avatar branch.
- PR #96 is open and draft, targeting `feature/uceno-unity-foundation`. Its latest commit `e02614de76f70110fe346f972e33a187f535ef0e` escapes the JSX apostrophe in addition to the earlier typed call-audio and Next.js Link fixes. No workflow run is attached to that latest commit, so the change is not yet fully validated. Keep PR #96 unmerged until fresh CI runs and review are complete.
- No merge, rebase, production database mutation, production deployment, Unity Editor compilation/import, genuine rig manifest generation, Addressables publication or Unity Android runtime test occurred.

**Plan 6 remains IN PROGRESS.** The immediate code gate is fresh validation of the separate shared lint fix and safe resolution of remaining `app/page.tsx` type/lint errors. Avatar runtime acceptance remains blocked by the missing verified imported character prefab/Addressables entry and Unity Editor workstation.


## 2026-12-08 — block selection before account identity load

- Review of the current Unity identity client found that `Select` could submit a character choice before the account identity GET had completed. In that state, the client still held its default local version value (0), so an existing account identity would produce an avoidable optimistic-concurrency conflict.
- Added a fail-closed `hasLoaded` guard before character selection. The client now requires a validated identity/catalogue response before it can issue a selection PUT.
- Added a focused source-contract regression test for this ordering requirement.
- Commits: `d3be987c2c26d2d69f19361602cd350b591355a5` (Unity client) and `ceb9d65a1fb6c3df742a909a8f74783b5525d04f` (test).
- No workflow run is attached to the latest head yet. This change is not yet CI-verified or Unity-compiled.
- PR #74 remains open, draft and unmerged. Its comparison against `feature/uceno-unity-foundation` is diverged (111 commits ahead, 17 behind); synchronization PR #90 remains open and non-mergeable. Do not merge either PR until the incoming base commits are reconciled and current-head checks pass.
- No migration, production deployment, Addressables publication, Unity Editor import/compile, or APK build was performed.

**Plan 6 remains IN PROGRESS.** The next code check is the new focused test and current-head CI. The main functional blockers remain a verified imported humanoid prefab and rig report, stable Addressables content, selection-to-spawn integration, and cross-world/device runtime evidence.


## 2026-12-08 — clear account-scoped avatar cache on session replacement

- A further session-lifecycle review found that `Initialize` replaced the session reference but retained the prior session's cached character catalogue, selected character ID, identity version, conflict flag and unavailable-selection flag. If the component were reused after sign-out/account switching, stale account data could remain visible until the next successful GET.
- Updated `AvatarIdentitySyncClient.Initialize` to clear all account-scoped cached state before loading the new session and notify UI subscribers so stale selections can be cleared immediately.
- Added a focused source-contract test asserting the reset of the catalogue, selected ID, version, conflict and unavailable flags, plus the UI change notification.
- Commits: `c48d0e1fbf007e01df92684312dd12f4a1bcaa44` (client) and `b00198843a1bad19ff8ca21e0bec8425ef0388ae` (test).

### CI evidence and remaining blockers

- The latest completed CI run for the preceding Plan 6 head showed avatar lint and avatar client-contract tests passing; Android shell compilation and debug APK artifact upload also passed.
- The same run failed the full web build on pre-existing application-wide lint errors (including explicit-any violations in social pages, a raw anchor to `/`, and an unescaped apostrophe in `app/world-entry/page.tsx`). This is not evidence that the new avatar changes failed; it still blocks the full CI acceptance gate.
- Latest two commits have not yet been verified by a new workflow run.
- PR #74 is still open and draft. Its branch remains diverged from `feature/uceno-unity-foundation` (112 commits ahead, 22 behind); PR #90's synchronization direction is also diverged (22 ahead, 112 behind). Do not merge based on GitHub's mergeable flag alone.
- No migration application, production deployment, Unity Editor compile/import, genuine rig import, Addressables publication or device test was performed.

**Plan 6 status: IN PROGRESS.** The next safe gate is to run current-head avatar tests and resolve the application-wide web-build failures. Branch synchronization remains a separate blocker; genuine humanoid asset and runtime acceptance gates remain outstanding.


## 2026-12-09 — isolate in-flight identity requests across account switching

- A lifecycle review found a race not covered by the previous cache-reset fix: clearing the selected character and catalogue in `Initialize` did not invalidate an already-running GET or PUT. A late response from the previous account could repopulate the new session's state, and the old operation could leave the client busy.
- Added a monotonically increasing session generation. Each GET/PUT captures the session object and generation at request start; after the network yield, a response from a replaced session is discarded before any account-scoped state is updated.
- Both request paths now use the captured session for the world URL and bearer token. Reinitializing the client resets loading/saving flags so the new session is not blocked by an obsolete request.
- Added source-contract checks for generation invalidation, busy-state reset, stale-response rejection and captured-session request construction.
- Commits: `9dfd9d8273f1e9dc6b18bd83185f412d1f79f351` (Unity client), `3d4a2b3161717ea6118f5e9a49fb69ae8fb0ca19` (tests), `d6a4f1b6a3ca55775a6dd995bfaef7b83176fafc` (test matcher correction).
- The latest head has not yet received a CI run. The new source-contract tests are therefore not yet CI-verified, and the Unity client has not been compiled in Unity.
- No catalogue row, prefab, rig manifest, Addressables entry, migration application, production deployment, Unity import, APK build or device test was created/performed.

**Plan 6 remains IN PROGRESS.** This closes an account-isolation race in the identity client but does not complete avatar creation or spawning. The next safe checkpoint is fresh validation of the latest head, followed by branch ancestry reconciliation and the still-blocked genuine asset/Unity runtime acceptance gates.


## 2026-12-09 — follow-up CI exposed outdated source-contract expectations

- The five workflows for commit `3056541d34db092dbf0b00bf6da3529774e10d49` completed. Gateway build, Unity source validation, gateway tests, world-entry source contract, and humanoid animation source contract passed. The Android shell build and artifact upload passed.
- The full build failed in avatar source-contract tests, not because the new session-isolation behavior failed: an existing client test still expected request construction to read `session.WorldId`, `session.AccessToken`, and a parameterless `IdentityUrl()`. The implementation now intentionally uses a captured `requestSession` snapshot. A separate onboarding test still expected the old `LoadRoutine(completed)` signature.
- Updated both existing contract suites to assert the captured-session URL/token and the new `LoadRoutine(requestSession, generation, completed)` call.
- Commits: `c167bd4b5362751ee3e230422da969ea75c2079d` (client contract), `670fd393717a1e5e225657d609185cfe48a89278` (onboarding contract).
- The corrected test changes are committed, but no workflow run was yet visible for the latest PR head at the time of this update. Treat the corrected suite as unverified until fresh CI completes.
- No Unity Editor compilation, character asset import, rig report, Addressables publication, production migration, deployment, or Virtual World APK/device test occurred.

**Plan 6 remains IN PROGRESS.** The current actionable CI issue is a stale test expectation that has now been updated. Await fresh CI before proceeding to further integration changes; preserve the no-placeholder rule and keep branch reconciliation separate.


## 2026-12-09 — latest-head CI verified; web build remains blocked

- Refreshed PR #74. It remains open, draft and unmerged at head `27e1392136a7d5ca416a42404ebd0c596b35b3e5`.
- Fresh pull-request workflows are now present for this exact head. The avatar-specific lint and avatar client-contract test steps both passed in UCENO CI. The focused API/utility unit-test step passed. Unity source validation, gateway build/fencing tests, gateway activity tests, world-entry source contract, humanoid animation source contract and Android shell APK compilation/upload also passed.
- The full web build still fails on existing repository-wide lint errors. Observed failures include explicit `any` in moderation/user API routes and two issues in `app/world-entry/page.tsx` (a raw anchor to `/` and an unescaped apostrophe). These are not in the avatar implementation, but they block the required full build and downstream smoke checks. They must be fixed in their owning workstream; do not suppress the rules or misreport the build as passing.
- Current branch comparison against `feature/uceno-unity-foundation`: 122 commits ahead and 22 behind, with diverged ancestry. PR #74 being marked mergeable does not resolve that divergence. PR #90 remains open and currently reported non-mergeable; do not merge either PR.
- No Unity Editor compilation, imported production humanoid, generated rig capability manifest, committed Addressables settings/entries, selection-to-spawn runtime, migration application, production deployment or device acceptance was verified.
- The Android debug APK produced by CI is the social app shell build; it is not proof that the Unity Virtual World avatar flow runs on device.

**Plan 6 remains IN PROGRESS.** The avatar source-contract regression is cleared by fresh CI, but full repository build, branch synchronization, genuine character asset import, Addressables integration, spawn lifecycle and Unity/device acceptance remain open.


## 2026-12-09 — prevent stale account UI callbacks after session replacement

- A second lifecycle review found that the previous generation guard protected stored identity state but still invoked the completion callback when an old GET/PUT returned after account switching. That callback could update a screen or controller now associated with the replacement account, despite the response itself being discarded.
- Changed both stale-response branches to exit silently after detecting a generation/session mismatch. Reinitialization already resets the old loading/saving flags; the stale coroutine must not mutate the new session or notify potentially reused UI callbacks.
- Added a source-contract regression test that checks both GET and PUT stale-response guards suppress completion callbacks.
- Commits: `aa0d01b41722455eb05acfdef1d4a53e83689812` (client fix), `7ca8b75b1c1b07b92d3574e06dc8b5faa7ca93dd` (regression test).
- The latest head has no workflow runs visible yet. The new test and change are not yet CI-verified. The previous head's avatar-specific lint and contract tests passed; full web build remained blocked by existing repository-wide lint errors.
- No Unity Editor compile, genuine avatar asset import, Addressables publication, migration application, deployment, or device runtime validation was performed.

**Plan 6 remains IN PROGRESS.** Session replacement now also suppresses callbacks from stale in-flight requests. Await fresh CI, then continue auditing the account identity-to-customization UI and spawn boundary without introducing local prefab fallbacks.


## 2026-12-09 — connect approved character catalogue to the customization HUD

- The creator HUD previously loaded and displayed the account's selected character ID but exposed no way to choose from the server catalogue. This left account identity persistence disconnected from an actual user-facing selection action.
- Added a scrollable approved-character list to the HUD. It reads only `AvatarIdentitySyncClient.AvailableCharacters`, labels the current selection, and calls the existing optimistic-concurrency `Select` operation. Selection controls are disabled while identity requests are active or while a reversible appearance preview is open.
- When the server catalogue is empty, the HUD states that no approved character assets are published; it does not manufacture entries. Empty-state panel sizing and missing display-name handling were also guarded.
- Added an onboarding source-contract test for catalogue-backed selection and preview/request gating.
- Commits: `4c7ab32c1c40edcb54aa0045f5483eca85f9af2f` (HUD selection UI), `a0a3163b14fa904b7e2373ba376087c3669a7806` (contract test), `e97adac453549a993368428ac6b94ca5ddbdc3f5` (layout/label guard).
- No CI workflow is visible yet for the latest head. The selection UI and new contract assertion remain unverified until fresh CI and Unity Editor compilation.
- This connects account selection to the creator interface, but does not spawn a humanoid. A real approved prefab, imported rig, versioned Addressables entry and explicit selection-to-spawn adapter remain required. No placeholders were added.

**Plan 6 remains IN PROGRESS.** Next acceptance step: validate the new HUD contract and audit the runtime spawn boundary before implementing any spawn path.


## 2026-12-10 — latest-head CI review and selection-to-spawn boundary audit

- Refreshed PR #74 at head `145bec247acd2c2e81905451688fb53d018a299a`. It remains open, draft and unmerged. The branch is 130 commits ahead and 22 behind `feature/uceno-unity-foundation`; ancestry is still diverged.
- Fresh PR workflows now exist for this exact head. In UCENO CI run 510, `npm run lint:avatar` passed and `npm run test:avatar-client-contract` passed with 16 tests and zero failures. The Android shell job compiled and uploaded its debug APK artifact. The full `npm run build` job failed during Next.js lint/type validation on repository-wide existing issues, including explicit `any` in moderation/user API code and two `app/world-entry/page.tsx` errors (raw anchor to `/` and unescaped apostrophe). No avatar file was named in the reported build errors. Do not suppress rules or treat the full build as passing.
- On the same PR head, World Gateway Tests, World Gateway Activity Tests, World Entry Gateway Source Contract, Humanoid Animation Source Contract, gateway build and Unity source validation passed. The combined World Gateway and Unity Client workflow failed only at its web-app-build job. The Android shell artifact is not a Unity Virtual World runtime/device acceptance result.
- Rechecked PR #90, “Sync UCENO world gateway and city-audit updates into avatar plan branch”. It remains open and non-draft, with the foundation branch as head and the avatar branch as base. Its current head has 22 commits not yet in the avatar branch. The exact head's checks include failures in UCENO CI, World Gateway and Unity Client, city architecture source discovery/acquisition, and the Nine-City Imported Art Release Gate. Passing gateway/source checks do not make this synchronization safe to merge. Keep PR #90 and PR #74 unmerged until the combined branch is reviewed and current-head checks pass.
- Audited the avatar runtime boundary from the PR branch tree and source. `AvatarIdentitySyncClient.Select` validates enabled server-catalogue metadata and persists the selected character ID/version; its class contract explicitly says it does not load a prefab. `AvatarCustomizationHud` exposes catalogue selection but has no spawn handoff. `WorldContentDelivery` downloads and retains label-based assets/scenes, but no avatar-specific prefab instantiate/replace adapter or spawn coordinator exists in the current UCENO scripts. The tree also contains no committed Addressables settings/group/entry assets under the Unity project paths inspected.
- The default-avatar FBX path and parameter JSON exist in source, but the binary could not be inspected as text and no generated rig capability manifest from an imported asset was evidenced. The Editor validator/exporter require a real Unity import to produce meaningful rig, renderer, blendshape and animation facts. The server catalogue remains intentionally empty; no fake entries or local prefab fallback were added.
- Next implementation boundary is therefore defined, not yet implemented: a spawn adapter must consume a server-approved catalogue record, resolve its versioned Addressables prefab, validate the imported runtime rig/Animator contract against the approved rig profile, instantiate successfully before replacing the currently active avatar, and release/clean up failed or superseded instances. It must fail closed when any of those checks are absent. Do not code a pretend adapter against unverified keys or rig metadata.
- No Unity Editor compilation, genuine FBX import, manifest generation, Addressables publication, runtime spawn test, database migration, production deployment, or Virtual World Android device test occurred.

**Plan 6 remains IN PROGRESS.** Avatar-specific lint and 16 client-contract tests are green at the latest head; the full web build and synchronization PR remain blocked. The next safe work is to prepare and test the spawn adapter contract against real imported asset metadata once the Unity import/Addressables inputs exist, while preserving the empty catalogue and all acceptance gates.


## 2026-12-10 — fix creator HUD selection lockout

- A UI lifecycle review found a concrete regression in the catalogue selector: opening the customization panel automatically starts `AvatarCreatorSession`, while the catalogue buttons were disabled whenever that session was active. This meant the character-selection list was always disabled during normal use, even when the identity request was idle.
- Removed the preview-session condition from the catalogue interaction guard. Selection remains disabled while identity load/save requests are active; appearance preview remains reversible and separately managed. This avoids coupling account identity selection to palette-preview state.
- Added a source-contract regression assertion that the catalogue selection guard depends on identity request state and does not depend on `creatorSession`.
- Commits: `e8f9fc816b08c1ccaa51de5bc34f8d94416d7a35` (HUD fix), `fa41bd28cf1dc4641dad08001726e78a6254e658` (regression test).
- The fix does not create a spawn path: selecting a catalogue character still persists account identity only. Actual avatar instantiation remains blocked on verified imported rig metadata and Addressables prefab entries.
- CI for these two commits is pending; no Unity Editor/device test was possible.

**Plan 6 remains IN PROGRESS.** The catalogue selection control is now enabled during the normal creator session lifecycle, subject to identity request state. Await fresh CI to verify the fix and regression test.
