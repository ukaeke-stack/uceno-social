# UCENO Social and Virtual World Requirement Ledger

**Checkpoint:** 2026-12-01  
**Scope:** Preserve the complete approved product roadmap. Statuses below distinguish source implementation from CI, integration, deployment and device evidence.

| Requirement | Status | Evidence | Blocker / dependency | Next action |
|---|---|---|---|---|
| Nine-city imported art: 108 unique prefabs, nine source manifests, nine city HDRIs, 36 additive district scenes, city-specific architecture, environments, homes and landmarks | **Blocked — source acquisition incomplete** | PR #38 head `2bb613f66800009a9fb2932ce7879690cb4938ae`; acquisition run [46462139433](https://github.com/ukaeke-stack/uceno-social/actions/runs/46462139433) completed failure and retained artifact [15400188297](https://github.com/ukaeke-stack/uceno-social/actions/runs/46462139433/artifacts/15400188297) (52,416,875 bytes; SHA-256 `6024ff9dd73112e6d38f14ddadbae46f44ded219c1b4bfec7a4e8a57667f193b`). Its strict city-architecture test suite passed 141/141. Tevy supplied 24 CC0 source buildings across all nine city themes (1–4 per city), with 72 LOD binaries and 24 textured LOD0s. 3DAssets.dev downloaded 10 additional full-building GLBs across SolsticeBay (1), AuroraHeights (1), MonsoonHarbour (1) and AtlasFrontier (7); only 2/10 contain embedded images and 8 are textureless. 3D Valley returned zero qualifying candidates in all nine cities. Combined binary/provenance audit: 34 source models, 26 with embedded texture evidence, zero binary/provenance errors, but status `blocked_texture_evidence`. Imported-art gate [46462139427](https://github.com/ukaeke-stack/uceno-social/actions/runs/46462139427) failed with 117 missing records: nine source manifests plus 108 configured prefabs. | Source GLBs are not Unity-imported prefabs or visual approvals. No complete city source manifests or 108 prefabs are present. The 9 HDRIs, 36 district scenes, interiors, city-specific visual quality and runtime suitability remain separately unverified. | Keep the full-building, CC0, realistic-style, dimensions, city-theme, embedded-texture and authored-LOD requirements strict. Expand genuine source coverage across all cities, then import and visually review real assets; never create placeholders or promote catalogue results to accepted prefabs. |
| Unity scenes, avatars, interactions and Android lifecycle | **Source work; runtime unverified** | Humanoid animation source contract passed on head `18c226fb5533d90718afe4605e6dcfaca01b7944` in run [45963309896](https://github.com/ukaeke-stack/uceno-social/actions/runs/45963309896). Home interior source contract is tracked separately in CI. | No Unity Editor compilation, imported-scene inspection, avatar visual approval or physical Android test. Unity licensing is not verified. | Complete qualifying source art first; then validate imports, scenes, rig compatibility, collision and Android lifecycle in Unity Editor/device. |
| Addressables remote/versioned delivery, automatic on-demand downloads, cache, progress and retries | **Source checks passed; integration unverified** | Content delivery source checks passed on the checkpoint head in run [45963309921](https://github.com/ukaeke-stack/uceno-social/actions/runs/45963309921). | No published remote catalog/bundles, Unity runtime download test or device cache/retry verification. | Verify Unity Editor package resolution and artifact handoff, then publish/test versioned content only after source-art acceptance and authorization. |
| World gateway, sessions, districts, persistence and multiplayer | **Source/CI verified; runtime unverified** | World Gateway Tests [45963309916](https://github.com/ukaeke-stack/uceno-social/actions/runs/45963309916), World Gateway Activity Tests [45963310043](https://github.com/ukaeke-stack/uceno-social/actions/runs/45963310043), and World Entry Gateway Source Contract [45963310034](https://github.com/ukaeke-stack/uceno-social/actions/runs/45963310034) passed on the checkpoint head. | Gateway and instances are not deployed. Required database migrations are not confirmed applied. Multi-process failover, fencing, stale-host revocation and relay suppression are not device/integration verified. | Review migration sequence and integration tests; validate lease/authority failure cases; deploy only with explicit approval and verified secrets. |
| UCENO Social identity, feeds, messaging, calls, stories, audio and trust/safety | **Partially implemented; current acceptance not re-audited** | Existing open work includes PRs #2, #12, #24 and #26; prior source work covers account, feed, media, call and moderation flows. | Remaining notification/audio lifecycle and cross-device behavior require current-head review and physical-device tests. | Re-audit open PRs and call/story/privacy acceptance after the city acquisition blocker is stabilized. |
| Activities, treasure hunts and earned/purchased credits | **Source work in draft PRs** | PR [#44](https://github.com/ukaeke-stack/uceno-social/pull/44) contains earned-credit policy; PR [#46](https://github.com/ukaeke-stack/uceno-social/pull/46) contains mission/treasure validation. | PRs remain open/draft; migrations and database concurrency tests are not confirmed applied. | Verify idempotency, replay protection, team/global allocation and reward invariants; retain the complete activity roadmap. |
| Marketplace, creator tools, governance and payments | **Partially implemented; financial actions disabled** | Existing virtual-world source includes marketplace and moderation foundations. | Paystack live configuration remains deferred; escrow remains disabled; settlement, refunds, dispute finalization and delivery are incomplete. | Continue non-financial creator/governance work; do not enable payments or escrow until the complete safety and settlement gates pass. |
| Backend, security, observability, accessibility, localization and release | **Partially implemented; production release blocked** | Source and CI contracts exist across the repository. | Production migrations/deployment, Unity build, remote content publication, end-to-end integration and release-device verification are outstanding. | Maintain security/privacy/economy invariants; complete integration and release evidence without production writes or APK builds absent authorization. |

## 2026-11-28 verification checkpoint

- Core Unity feature branch: `feature/uceno-unity-foundation`, head `3e235c954a31c46c1be81b0ab56ef993e5d5fd0b`; PR [#38](https://github.com/ukaeke-stack/uceno-social/pull/38) remains draft and unmerged.
- City acquisition run [45999334846](https://github.com/ukaeke-stack/uceno-social/actions/runs/45999334846) failed overall. The 3DAssets.dev stage returned 10 acquired GLBs, but only four cities had any acquired building models (Solstice Bay 1, Aurora Heights 1, Monsoon Harbour 1, Atlas Frontier 7). The Tevy stage remained under target in every city; 3D Valley did not produce qualifying coverage for every city. The integrity/texture audit step completed, but no Unity import or visual approval is inferred.
- Nine-city imported-art gate [45999334969](https://github.com/ukaeke-stack/uceno-social/actions/runs/45999334969) failed with 117 missing/invalid source-art records. This is still nine manifests plus 108 configured prefabs; do not create empty manifests or placeholder prefabs to satisfy the validator.
- Supplementary Poly Haven discovery branch: PR [#49](https://github.com/ukaeke-stack/uceno-social/pull/49), head `1a32a6c46f922c2ea467ec915c33790ba7838765`. Live discovery run [46127115261](https://github.com/ukaeke-stack/uceno-social/actions/runs/46127115261) passed compile and nine unit tests, scanned 522 catalogue models, and returned 318 role-based candidate records. Role matches: interiors 119, transport/industrial 71, vegetation 62, terrain 37, commercial 30, street furniture 15, landmarks 11, civic/cultural 7, recreation 7, residential 1. No candidate passed the whole-building title screen; all remain candidate-only. Per-city theme counts are possible overlapping matches, not assignments. Artifact: [Poly Haven candidate report](https://github.com/ukaeke-stack/uceno-social/actions/runs/46127115261/artifacts/15256107723).
- The Poly Haven source is useful for supplementary interiors, vegetation, terrain and street props, not for closing the nine-city complete-building gate. It did not download or import any model and created no source manifests or prefabs.
- PR #49's first CI run [46126820163](https://github.com/ukaeke-stack/uceno-social/actions/runs/46126820163) automatically compiled and uploaded a 4,333,019-byte Android debug APK artifact (artifact ID `15256590074`) before the explicit-dispatch guard was added. This was unintended; the artifact was not deployed or device-tested. The subsequent CI run [46127115291](https://github.com/ukaeke-stack/uceno-social/actions/runs/46127115291) still fails at `npm run build`: `team-treasure-runtime.ts` imports the missing `treasure-distribution-policy.js`; ESLint also reports `nextVitals is not iterable`. Its Android shell job was **skipped** after the workflow was gated behind explicit manual dispatch input, so no second APK was built.
- Source contracts on PR #38 previously passed for city asset audit, gateway, activity, entry, content delivery, humanoid animation and voice HUD. They do not prove Unity Editor compilation, scene export, Addressables publication or device behavior.
- No production migration/deployment, payment activation, escrow enablement, Unity Editor build, Addressables publication, or physical Android test was performed.

**Status rule:** a catalogue result or verified GLB is source material, not an imported prefab. A source-contract check is not a Unity Editor/device test. Do not promote any requirement to complete without the corresponding artifact and acceptance evidence.


## 2026-11-30 verification checkpoint

- Current repository default branch remains \`main\` at \`01a40f3484db4e5fa55bde37cad9809790be7760\`. PR [#38](https://github.com/ukaeke-stack/uceno-social/pull/38) remains draft/unmerged at \`176a8358975e2a68c075c595c9e21641625885c4\`. PR [#50](https://github.com/ukaeke-stack/uceno-social/pull/50) remains draft/unmerged; its latest head is \`c98334b5202344c562bce5555786af957f8d388a\`.
- **Nine-city acquisition remains blocked.** The latest source-acquisition run [#523](https://github.com/ukaeke-stack/uceno-social/actions/runs/46264706261) completed with an overall failure. Tevy retained 24 complete-building candidate records with 72 LOD binaries and 24 textured LOD0 files, but per-city coverage remained only 1–4 candidates against its 12-candidate workflow target. 3DAssets.dev acquired 10 additional GLBs across four cities (Solstice 1, Aurora 1, Monsoon 1, Atlas 7); the audit found only 2 textured models and 8 textureless models. 3D Valley returned zero qualifying candidates for the nine cities. These are source candidates/binaries, not accepted city prefabs.
- The strict imported-art release gate [#634](https://github.com/ukaeke-stack/uceno-social/actions/runs/46264706133) still fails with 117 missing/invalid source-art records: nine city \`source-manifest.json\` files plus 108 configured prefab files. No empty manifests, generated placeholders or fabricated approvals were added. The nine-city imported-art requirement remains **blocked**.
- Poly Haven discovery [run 46356834201](https://github.com/ukaeke-stack/uceno-social/actions/runs/46356834201) inspected 522 catalogue models and returned 318 role/theme candidate matches, but zero whole-building screen candidates. It is discovery-only: no source binaries, city manifests or Unity prefabs were produced.
- PR #50 now hardens the manifest validator: for \`downloaded_verified\` and later states, it resolves a relative source path inside a configured root and verifies that the actual file exists and matches both recorded byte size and SHA-256. It rejects missing files, size/hash mismatches, absolute paths, parent traversal, Windows separators and paths escaping the source root. Manifest validation run [#8](https://github.com/ukaeke-stack/uceno-social/actions/runs/46390633520) passed Python compilation and all 14 unit tests.
- PR #50's UCENO CI run [#224](https://github.com/ukaeke-stack/uceno-social/actions/runs/46390633538) still fails its web build on the unrelated \`nextVitals is not iterable\` ESLint configuration issue and missing \`./treasure-distribution-policy.js\` import in the treasure runtime. Its Android shell job was skipped after adding an explicit \`workflow_dispatch\` / \`build_android=true\` guard on that feature branch.
- **Build-safety incident:** the preceding PR #50 CI run [#223](https://github.com/ukaeke-stack/uceno-social/actions/runs/46390022517) executed an unrequested Android debug APK build because the base-branch workflow had no explicit-dispatch guard. The uploaded artifact (ID \`15362107593\`) was deleted. It was not deployed or device-tested. No further APK build was initiated in this run. The default branch remains unchanged until an authorized merge; the guard is present only on the feature branches that include it.
- No production migration, production deployment, Paystack activation, escrow enablement, Addressables publication, Unity Editor compilation, Unity scene export, or physical Android test was performed.

### Next actions

1. Keep the nine-city gate strict. Expand lawful asset sourcing by functional role—complete architecture, environment pieces and dedicated landmarks—without counting components, low-poly packs or catalogue results as accepted prefabs.
2. Consolidate actual source binaries, licence records, file sizes and checksums into the production manifest format; retain visual-review and Unity-import states as pending until those events occur.
3. Continue non-Unity-dependent gateway, activity, social, security and test work on their existing branches, while keeping production migrations and financial actions disabled.
4. After licensed Unity Editor/workstation access is available, run the SolsticeBay import-only pilot and record actual import, prefab, visual-review and Addressables evidence before scaling to the remaining cities.
5. Review the CI workflow guard before any future PR is allowed to trigger an Android build. The main branch's workflow is not yet changed by these draft PRs.


## 2026-11-30 09:48 UTC acquisition artifact checkpoint

- Latest architecture acquisition run: [46391503005](https://github.com/ukaeke-stack/uceno-social/actions/runs/46391503005), PR #38 head 03d697c65cf0ed194fe43af371a7e60585deae30. The run failed and uploaded artifact [15364818435](https://github.com/ukaeke-stack/uceno-social/actions/runs/46391503005/artifacts/15364818435), 52,417,160 bytes, SHA-256 cdee3108662c3e86b7e18da0ca40bf3e295516323a35abcb7705b6e4b1c2a684. The archive and its manifests, audit report and model inventory were downloaded and inspected.
- The artifact contains 34 source-model GLBs: 24 Tevy models and 10 3DAssets.dev models. Binary/provenance audit: 34 valid model records, 72 Tevy LOD binaries, 24 textured Tevy LOD0 files. Across both sources, 26 models have embedded texture evidence and 8 3DAssets.dev models are textureless. Audit status is blocked_texture_evidence; the workflow correctly remains failed. This is source acquisition and binary evidence only—not Unity import, visual acceptance or prefabs.
- Per-city raw source-model counts (Tevy + 3DAssets.dev): SolsticeBay 3, VerdantReach 4, NexusDelta 4, AuroraHeights 3, SaffronDunes 1, MonsoonHarbour 3, EclipseCentral 2, OriginPlains 3, AtlasFrontier 11. Texture-qualified counts: 3, 4, 4, 2, 1, 3, 2, 3, 4 respectively. All eight textureless models are in AuroraHeights (1) and AtlasFrontier (7). The 3DAssets.dev models have no three-level LOD evidence in this artifact. These are not accepted prefab counts.
- The same head's [nine-city imported-art gate](https://github.com/ukaeke-stack/uceno-social/actions/runs/46391502934) failed. City source manifests and configured prefab files remain missing. No source manifests or prefabs were generated from candidate data to bypass the gate.
- Provider coverage remains incomplete: Tevy supplies only 1–4 models per city against the workflow's 12-candidate target; 3D Valley produced no qualifying full-building coverage; 3DAssets.dev added models only to SolsticeBay, AuroraHeights, MonsoonHarbour and AtlasFrontier. The 34-model artifact is useful source material but does not close the nine-city release gate.
- On this head, city-asset audit regression, home-interior source contract, content-delivery source contract, gateway source contract, humanoid-animation source contract, voice-HUD source checks, gateway tests and activity tests passed. Acquisition and imported-art gate jobs failed. These source/CI results do not establish Unity Editor compilation, scene export, Addressables publishing, visual approval or Android behavior.

### Next actions from this checkpoint

1. Preserve the 24 Tevy textured three-LOD source models and their manifest-pinned hashes as the strongest current architecture intake batch; review exact city fit and licence/provenance before Unity import.
2. Reject or quarantine the eight textureless 3DAssets.dev models from the import queue until genuine texture maps are obtained from the licensed source or the models are replaced.
3. Expand full-building acquisition for under-covered cities. AtlasFrontier's eleven raw candidates are not eleven accepted prefabs and must pass visual, LOD and collision review.
4. Keep the 117-record imported-art gate strict. The next meaningful milestone is an actual Unity import-only pilot from a manifest-pinned, textured source model, followed by human visual review—not another catalogue count.
5. The import-only workflow is manually dispatched and guarded by UCENO_UNITY_CONTENT_EXPORT_ENABLED; Unity licence/workstation availability remains unverified. Do not start it or claim import success without those prerequisites and explicit authorization.


## 2026-12-01 coordinator checkpoint

- Main branch latest observed commit: `e9ecd2eda3eb9759dec4136ed076c2d0f226ae25`. PR [#38](https://github.com/ukaeke-stack/uceno-social/pull/38) remains open, draft and unmerged at `2bb613f66800009a9fb2932ce7879690cb4938ae`.
- Acquisition run [46462139433](https://github.com/ukaeke-stack/uceno-social/actions/runs/46462139433) completed. Tevy selected/acquired 24 source models with 72 LOD binaries and 24 textured LOD0s; 3DAssets.dev downloaded 10 more full-building GLBs; 3D Valley found no qualifying candidates. Eight of the 10 3DAssets.dev GLBs have no embedded images. The acquisition workflow failed its per-city coverage and source-texture gates, as intended. Its 89-file artifact is retained for audit; it is not a city pack.
- The nine-city imported-art gate [46462139427](https://github.com/ukaeke-stack/uceno-social/actions/runs/46462139427) failed with 117 missing/invalid records. No prefabs or manifests were fabricated.
- This checkpoint adds a fail-closed acquisition guard: a downloaded GLB is not written into the 3DAssets.dev acquisition manifest unless an embedded image is referenced by a material texture. The manifest records the embedded image count. This keeps textureless and external-only assets out of the import queue; it does not confer visual approval, LOD acceptance or Unity import.
- Two deterministic regression tests cover bufferView and data-URI embedded images, extension-backed texture sources, external-only images and embedded images unused by materials. The new commit's CI is pending at the time of this ledger update.
- No requirement is promoted to imported, visually approved, Unity-compiled, Addressables-published, deployed or device-verified. The nine-city imported-art release gate remains blocked.


## 2026-12-01 manual coordinator checkpoint — acquisition failure analysis and new source pool

- Live repository inspection: default branch `main` remains at `e9ecd2eda3eb9759dec4136ed076c2d0f226ae25`. PR [#38](https://github.com/ukaeke-stack/uceno-social/pull/38) is still open, draft and unmerged; current head `2ac8b0c8c2f09ffa6f8d0d48091570c124721fea`. No active GitHub Actions runs remained at inspection time.
- Acquisition workflow [46601952888](https://github.com/ukaeke-stack/uceno-social/actions/runs/46601952888) completed failure, not cancellation. The test, Tevy discovery, 3D Valley discovery, 3DAssets.dev discovery/download and audit steps all ran. Only two full-building GLBs were acquired across nine cities: SolsticeBay 1 and MonsoonHarbour 1; the other seven cities had zero acquired models. The workflow correctly failed the 12-per-city acquisition threshold and uploaded partial evidence artifact [15465712088](https://github.com/ukaeke-stack/uceno-social/actions/runs/46601952888/artifacts/15465712088) (52,178,258 bytes). The log shows the failure was insufficient qualifying source supply, not a test failure.
- The same head's imported-art gate [46601952997](https://github.com/ukaeke-stack/uceno-social/actions/runs/46601952997) failed: nine city source manifests and 108 configured prefabs remain absent (117 records). Source discovery or a downloaded GLB is not a Unity prefab.
- The latest city acquisition commit added a fail-closed material-texture check. Its city asset audit regression passed; world gateway source contract, world gateway tests, activity tests, content delivery source checks, humanoid animation source contract, voice HUD checks, home interior source contract and Unity Build Automation artifact handoff checks also passed. The nine-city imported-art gate and city acquisition workflow failed as described above. These are source/CI checks only.
- A further public source pool was reviewed: [Innerscene's Free Parts Library](https://www.innerscene.com/tools/library) states that its library content is public domain CC0. Five individual CC0 GLB pages were inspected:
  - [Seoul-style mixed-use shop street block](https://www.innerscene.com/tools/library/3d-parts/seoul-style-mixed-use-shop-street-block-8fab92ea): 734 KB; declared overall dimensions 60 x 28 x 17.95 m; seven 3–5-storey buildings, retail frontages, balconies, sidewalks and road. Potential SolsticeBay cultural-architecture candidate only; no city assignment or visual acceptance.
  - [Modern glass office, 14 storeys](https://www.innerscene.com/tools/library/3d-parts/detailed-facade-building-modern-glass-office-14-storeys-fe7ed50e): 2.0 MB; declared dimensions 26 x 30 x 57.7 m; full glass office tower with glazed lobby and roof plant. Potential NexusDelta candidate only; no city assignment or visual acceptance.
  - [Detailed downtown district, 360 x 360 m](https://www.innerscene.com/tools/library/3d-parts/detailed-downtown-district-360-x-360-m-9-street-level-tiles-4d41fbe8): 36.2 MB; broad urban district candidate, but exceeds the current 25 MiB single-model acquisition limit and is not assigned to any city.
  - [Classic brick mixed-use building, six storeys](https://www.innerscene.com/tools/library/3d-parts/detailed-facade-building-classic-brick-6-storeys-83165656): 4.9 MB; declared dimensions 22.8 x 21 x 29.2 m; generic urban building, not assigned to a city.
  - [Hotel lobby with reception desk](https://www.innerscene.com/tools/library/3d-parts/hotel-lobby-with-reception-desk-5e2f800f): 786 KB; declared dimensions 16.2 x 12.2 x 4.6 m; candidate shared interior, not assigned to a city.
- These Innerscene records are **discovery candidates only**. No binary was downloaded, checksum-verified, GLB-inspected, visually reviewed or imported in this run. The individual pages state CC0; the source library's terms also distinguish some external public-domain material, so every candidate must retain its individual source/licence evidence. No prefab or city manifest was created from these pages.
- No roadmap requirement moved to imported, visually approved, Unity-compiled, Addressables-published, deployed or device-verified. The nine-city release gate remains blocked.

### Next acquisition checkpoint

1. Add a dedicated Innerscene source adapter using the observed per-model download endpoints; verify the individual page's CC0 statement before downloading, then checksum and inspect the actual GLB binary, embedded material textures, geometry, dimensions, node/mesh structure and external-URI absence.
2. Keep source candidates separate from city assignments. Require an explicit city-theme match and visual review before assigning a model to a city. Do not reuse a generic downtown model as nine city-specific assets.
3. Treat the 36.2 MB district as remote-content candidate material, not as a compliant single asset under the existing 25 MiB acquisition cap. Any conversion/chunking must preserve quality and be tested before acceptance.
4. Keep the 117-record imported-art gate failing until real source manifests and 108 genuine imported prefabs exist. Unity Editor import, visual QA and Addressables publication remain separate acceptance steps.
5. Continue other independent roadmap work only after this source-acquisition checkpoint is stable; preserve all existing scope and mobile-first small-APK requirements.



## 2026-12-02 manual coordinator checkpoint — acquisition artifact audit

- Repository state was re-read before this checkpoint. PR [#38](https://github.com/ukaeke-stack/uceno-social/pull/38) is still open/draft/unmerged on `feature/uceno-unity-foundation`, head `b382781f8e5984c712b77dc1c29a4a2fa318cde6`, base `feature/uceno-virtual-world-architecture`. No merge, deployment, migration or APK build was performed.
- City acquisition workflow [46836852056](https://github.com/ukaeke-stack/uceno-social/actions/runs/46836852056) completed with failure at its final completeness guard. It preserved artifact [15583780284](https://github.com/ukaeke-stack/uceno-social/actions/runs/46836852056/artifacts/15583780284), 56,059,561 bytes, SHA-256 `c29f5e2c94f1eb098003e2aa70621c4220f8389e10e1ffb15f91acb23f187e9b`.
- Independently inspected the downloaded artifact. All 74 binaries referenced by the Tevy and 3DAssets.dev acquisition manifests matched their recorded byte sizes and SHA-256 hashes (74/74). The Innerscene source manifest contained three additional GLBs; their three file sizes and SHA-256 hashes also matched (3/3). Total: 77 manifest-referenced GLB binaries checksum/size verified.
- Source inventory: 24 Tevy complete-building candidates (72 LOD binaries; 24 textured LOD0s), three Innerscene candidates (one SolsticeBay mixed-use street block and two NexusDelta buildings), and two 3DAssets.dev buildings (SolsticeBay 1, MonsoonHarbour 1). The 3DAssets.dev acquisition audit reported two textured models and no binary/provenance errors. All Innerscene records explicitly remain `visual_review=pending` and `unity_imported=false`; the other providers' records are also source material only.
- The workflow's strict discovery report found no qualifying complete-building candidates in six cities from the 3DAssets.dev source search and only one or two in SolsticeBay/MonsoonHarbour. Tevy city coverage remains 1–4 acquired candidates per city, not the required 12. The workflow's final guard correctly failed. Its log also reports the Tevy, 3D Valley, discovery and acquisition stages as failed; artifact upload and the final binary audit completed.
- The same head's nine-city imported-art gate [46836862243](https://github.com/ukaeke-stack/uceno-social/actions/runs/46836862243) failed. The 108 configured prefab paths and nine complete Unity source manifests remain missing. No catalogue result, downloaded GLB, acquisition manifest or binary checksum is promoted to imported prefab or visually accepted city art.
- PR #38's source/CI checks for gateway, activities, content delivery, animation, home interior, voice HUD and artifact handoff completed successfully on this head. These checks do not establish Unity Editor compilation, scene export, Addressables publication, visual acceptance or Android device behavior.
- Separate active work was observed on PR #67: World Gateway Activity Tests and UCENO World Gateway and Unity Client were still in progress at inspection. No change was pushed to that branch or its workflows.
- PR #49's city-discovery checks and general CI were green on its current head, but that is discovery/test evidence, not source-asset acquisition or imported-art acceptance. PR #50's manifest-validation job passed, while its general CI remained failed. The main outstanding build defects recorded for PR #50 remain the missing treasure distribution policy import and ESLint `nextVitals is not iterable`.
- No roadmap requirement moved to imported, visually approved, Unity-compiled, Addressables-published, deployed or device-verified. The nine-city gate remains blocked.

### Next actions

1. Keep PR #38 acquisition changes isolated from the active PR #67 gateway test run. Reconcile stacked PR dependencies before considering any merge.
2. Review the three Innerscene GLBs for actual geometry, orientation, texture/material quality, city fit and source-declared dimension-axis semantics. Do not infer vertical axis from a three-number dimensions tuple without validating the source convention and model orientation.
3. Expand genuinely eligible source coverage for all nine cities. The next pipeline improvement should prioritize provider diversity and deduplication across overlapping catalogues, not looser quality filters.
4. Preserve all checksum-verified source binaries and manifests as pending review/import. Continue to require 108 genuine imported prefabs, nine complete city manifests, city-specific visual approval and authored LOD evidence.
5. Keep Unity licensing, Editor import, scene export, Addressables publication and Android device verification as separate gates. No APK build, production migration/deployment, payment activation or escrow enablement is authorized by this checkpoint.



## 2026-12-03 manual coordinator observation — independent gateway backlog

- While the city-art workstream remained selected, the already-running PR [#67](https://github.com/ukaeke-stack/uceno-social/pull/67) workflows were polled to completion without changing that branch.
- World Gateway Activity Tests run [47038365413](https://github.com/ukaeke-stack/uceno-social/actions/runs/47038365413) failed. PostgreSQL integration logs show `INSERT INTO virtual_world_activity_results ... RETURNING id` fails because column `id` does not exist. The activity-result persistence query and actual migration/table primary-key definition must be reconciled; do not guess the replacement column.
- UCENO World Gateway and Unity Client run [47038365427](https://github.com/ukaeke-stack/uceno-social/actions/runs/47038365427): gateway build passed, web-app build passed, Unity source validation failed. The failing source-contract assertion expected the event admission condition `ends > now && starts <= now + 30 * 60 * 1000`, which is no longer present in the checked source. The contract test must be updated only after reviewing the current policy semantics; do not rewrite production logic to satisfy a stale textual assertion.
- PR #67 remains draft/unmerged. These are independent backlog defects; no PR #67 files were changed in this coordinator run.



## 2026-12-03 scheduled coordinator checkpoint — city audit pipeline repair

- Current PR state was re-read at run start. PR #38 remains draft/unmerged on `feature/uceno-unity-foundation`, based on `feature/uceno-virtual-world-architecture`. PRs #49, #50 and #67 were also inspected. No merge or production operation was performed.
- All latest PR #38 workflows had completed before this run's source edit. The nine-city imported-art gate [47038657020](https://github.com/ukaeke-stack/uceno-social/actions/runs/47038657020) failed with missing city source manifests and configured prefab files. The city acquisition workflow [47038656989](https://github.com/ukaeke-stack/uceno-social/actions/runs/47038656989) failed because discovery/acquisition stages did not complete. The city audit regression workflow [47038656896](https://github.com/ukaeke-stack/uceno-social/actions/runs/47038656896) failed before tests could execute.
- Root cause fixed on the existing PR #38 branch: `scripts/audit-city-architecture-acquisition.py` contained a literal backslash-n sequence inside a Python expression at line 652, causing `SyntaxError: unexpected character after line continuation character` during `py_compile`. Replaced that malformed sequence with a real source newline. Commit: `bdcb6a54460fa95e173972e9fc57e39664405fa5`.
- This is a source syntax repair only. No local Python test execution or post-change CI result was available at checkpoint time; status is awaiting CI verification. Do not count the audit regression suite as passed until the rerun completes.
- The same audit log shows acquisition failure in Tevy, general discovery, acquisition audit and 3D Valley stages; Innerscene completed. The pipeline uploaded partial evidence and correctly returned failure. The nine-city gate remains blocked. No imported prefab, accepted manifest, visual review, Unity Editor import or Addressables milestone is promoted.
- PR #49's Poly Haven discovery checks and general CI remain green but do not satisfy complete-building acquisition/import. PR #50's manifest validation is green while general CI remains failed. PR #67's gateway tests are green, but activity persistence and Unity source validation failed in the previously inspected run; those defects remain in their own stacked branch and are not changed here.

### Next actions

1. Poll CI triggered by `bdcb6a54460fa95e173972e9fc57e39664405fa5`; confirm Python compilation and the audit regression suite run.
2. If compilation passes, inspect any subsequent audit assertions before further acquisition changes. Keep source manifests and model binaries as pending review until their provenance, dimensions, complete-building geometry, textures, city relevance and Unity import are verified.
3. Continue source coverage work only after the audit tool is executable; do not relax candidate thresholds to force the nine-city gate green.
4. Reconcile PR #38's stacked base and dependencies before any merge consideration. Keep PR #67 persistence schema and event-policy contract fixes isolated on their existing branch.


## 2026-12-04 Future-proof programme — first implementation increment

- Permanent programme source and cycle-review template are proposed in PR [#70](https://github.com/ukaeke-stack/uceno-social/pull/70); that PR remains draft/unmerged. The canonical ledger is this file, `docs/UCENO_REQUIREMENT_LEDGER.md`; the earlier programme note's assumed path `docs/UCENO_FULL_REQUIREMENT_LEDGER.md` was incorrect and must be corrected in PR #70 before merge.
- Started the first runtime implementation on `feature/uceno-intelligence-engine`, stacked on PR #68's current head. Added `runtime/world-gateway/src/intelligence-provider.ts`: provider-neutral capability declarations, explicit data-policy metadata, provider allow-lists, processing-region constraints, deterministic preference/priority selection, cancellation and fail-closed transient-only fallback.
- Added twelve fake-provider tests in `runtime/world-gateway/tests/intelligence-provider.test.mjs`; wired them into the gateway test script and CI branch filter. Added `docs/virtual-world/INTELLIGENCE_ENGINE_PROVIDER_CONTRACT.md`.
- **FUT-002 — In progress (source implementation):** provider interface and routing registry exist with fake-adapter tests. No live AI provider, vendor SDK, credentials, streaming, production endpoint, moderation pipeline or cost telemetry is connected. Provider data-policy metadata is declarative and must be independently verified before real user data is sent.
- **FUT-001 — In progress (governance):** review template and programme definition exist in PR #70. The cycle coordinator integration and recurring completed cycle record are not yet implemented.
- **FUT-003/FUT-004/FUT-005/FUT-006/FUT-007/FUT-008/FUT-009/FUT-010 — Not started or existing work remains separately tracked:** agent identity/permissions, governed memory, complete content-delivery acceptance, bootstrap/offline verification, cryptographic inventory/PQC plan, public API compatibility, full adoption review gates and production observability have not been implemented by this increment.
- Validation status: source and test files committed; GitHub Actions has been wired to run the build and test suite. No workflow result has yet been observed. Do not count these tests as passed until the run completes. No deployment, database migration, Unity build, APK build, provider purchase or production write was performed.

- Follow-up hardening added runtime validation of provider capabilities and adapter methods, plus an in-flight cancellation check. The test suite now contains 12 cases. Latest source branch head at this ledger update: `b2958c3b26236c765f4ef743ad0169a04b442d10`. Gateway workflow run [#1895](https://github.com/ukaeke-stack/uceno-social/actions/runs/47284114898) completed successfully on code commit `b2958c3b26236c765f4ef743ad0169a04b442d10`; the TypeScript gateway build and complete gateway test command passed: 155 tests passed, zero failed (including the 12 new provider-registry tests). This is source/CI verification, not live-provider, deployment or device verification.


## 2026-12-04 AI foundation checkpoint

- PR [#70](https://github.com/ukaeke-stack/uceno-social/pull/70) establishes the recurring future-technology review programme and template; it remains draft/unmerged.
- PR [#71](https://github.com/ukaeke-stack/uceno-social/pull/71) adds a provider-neutral intelligence interface/router and fake-adapter tests. Its tested code commit `b2958c3b26236c765f4ef743ad0169a04b442d10` passed the gateway workflow with 155 tests, 0 failures; no live provider is connected. PR remains draft/unmerged.
- PR #72 (agent authorization policy) adds a pure deny-by-default evaluator binding agent ID, owner ID, world scope, capability, optional resource scope, issue/expiry/revocation timestamps, plus minimal audit-event construction. This is policy source only; it is not yet wired into gateway transport, token authentication, grant persistence, consent UI or revocation APIs.
- PR #72 adds 11 unit tests covering exact grant matching, default deny, agent/owner isolation, world/resource boundaries, explicit world-wide scope, revocation, expiry, malformed grants and audit payload minimization. CI result must be recorded after it completes; no passing result is assumed here.
- No live provider, external tool execution, agent memory, social messaging/calling, commerce transaction, production migration/deployment, Unity build or APK was performed.


## 2026-12-04 Plan 7 — authorized agent runtime composition

- Added `runtime/world-gateway/src/authorized-agent-runtime.ts` to compose the deny-by-default `conversation.respond` authorization policy with the provider-neutral intelligence registry. The provider is invoked only after the grant evaluator authorizes the exact agent, owner, capability and world scope.
- Provider allow-lists, processing-region constraints, no-training/zero-retention requirements, output limits and cancellation are passed through to the existing provider registry.
- Denied actions return a policy decision and a minimal audit event where the grant/request identity is valid. Malformed grants fail closed without attempting audit construction or provider execution.
- Added seven fake-provider integration tests covering authorized invocation, capability/owner/world/expiry denial, capability separation and data-policy propagation. The tests are included in the complete gateway test command.
- **Scope boundary:** this is an in-process composition point only. The gateway's HTTP/WebSocket dispatch is not yet wired to it; it does not authenticate users/agents, persist grants, provide consent/revocation APIs, or persist audit events. It must not be exposed as production enforcement until those controls are implemented and reviewed.
- PR #72's three workflow runs on head `ed8f526d033e13dda2a454b0c57a6bfb5453d3fc` completed successfully: gateway tests, activity tests, web build, gateway build and Unity source validation all passed. This validates the prior provider/policy foundation, not this new increment.
- New composition source and tests are committed on `feature/uceno-authorized-agent-runtime`; validation is pending its own PR CI. No live provider, credentials, production migration/deployment, Unity Editor build or APK build was performed.


## 2026-12-04 Plan 7 status review — CI verified

- **Plan 7 — UCENO Intelligence Engine: IN PROGRESS, NOT COMPLETE.** Provider abstraction/routing and deny-by-default agent authorization have source and CI evidence, but the end-to-end production intelligence engine acceptance criteria are not met.
- PR [#73](https://github.com/ukaeke-stack/uceno-social/pull/73) adds the first in-process composition of authorization policy and provider routing. Its latest tested merge commit is `acb08a734b01d1d216062a50d36764edcb86bd96`.
- PR #73 CI completed successfully: World Gateway Activity Tests run [47287157600](https://github.com/ukaeke-stack/uceno-social/actions/runs/47287157600), UCENO World Gateway and Unity Client run [47287157616](https://github.com/ukaeke-stack/uceno-social/actions/runs/47287157616), and UCENO World Gateway Tests run [47287157620](https://github.com/ukaeke-stack/uceno-social/actions/runs/47287157620). Gateway TypeScript build, web build, Unity source validation and gateway/activity suites passed. Gateway test log reports 173 passed, 0 failed, 0 skipped.
- Completed source scope: provider-neutral adapter contract and registry; provider capability/data-policy declarations; provider allow-list and region filtering; no-training/zero-retention constraints; cancellation and transient-only fallback; deny-by-default grants scoped to agent, owner, world, capability and optional resource; expiry/revocation evaluation; minimal audit-event construction; in-process authorization-before-provider composition.
- Remaining acceptance work: trusted user/agent authentication; persistent agent identity and grants; user consent and permission-management UI/API; durable and promptly propagated revocation; enforcement at actual HTTP/WebSocket gateway dispatch (not caller-trusted in-process invocation); durable audit-event storage and monitoring; governed memory/personalization with user controls; real provider adapters and independently verified provider privacy/data-processing terms; streaming/speech/tool execution with separate capability enforcement; moderation/safety controls; rate/cost budgets, quotas and observability; integration/security testing with authenticated end-to-end flows; runtime deployment verification.
- **External blockers:** no new key or Unity licence is needed for the next source-only authorization, persistence-contract and gateway integration work. Real provider connection later requires approved provider credentials/configuration and verified data-processing terms. Unity Editor/device verification remains a separate environment requirement and is not a blocker for backend source work.
- **Plan decision:** continue Plan 7. Do not skip or mark complete. Do not deploy, enable live providers, or apply production migrations without explicit authorization and the required security review.


### 2026-12-04 Plan 7 — refreshed PR #73 head verification

- Re-inspected PR #73 and its current head: `7c15397888dea8d464b8fd7475d4bcda9e7f129f`. PR remains open, draft and unmerged; it targets the agent-authorization branch, not main.
- CI was re-run against this exact head after the ledger update. Runs: gateway tests [47287464117](https://github.com/ukaeke-stack/uceno-social/actions/runs/47287464117), gateway/web/Unity source checks [47287463184](https://github.com/ukaeke-stack/uceno-social/actions/runs/47287463184), and activity tests [47287463195](https://github.com/ukaeke-stack/uceno-social/actions/runs/47287463195). All jobs completed successfully.
- Both complete gateway test jobs report 173 passed, 0 failed, 0 skipped. Gateway TypeScript build, web build and Unity source validation passed. This remains CI/source validation only; no Unity Editor/device or APK verification was performed.
- No production deployment, database migration, live provider, or external credential activation was performed. Plan 7 remains **IN PROGRESS — NOT COMPLETE**.


### 2026-12-04 Plan 7 — audit-before-execution gate (PR #75)

- PR [#75](https://github.com/ukaeke-stack/uceno-social/pull/75) adds a mandatory asynchronous audit-writer dependency to authorized agent text generation.
- Valid authorization allow/deny decisions are passed to the audit writer before provider execution or return. If audit persistence rejects, execution fails closed and no provider is invoked. Malformed-grant denials remain fail-closed without attempting to construct an event from invalid identity data.
- Added tests for audit-before-provider ordering, denied-decision recording, and audit-store failure. The audit writer is an injected persistence port only; a trusted durable database adapter and gateway wiring are still outstanding.
- PR #75 is draft/open/unmerged. CI is running against code head `c2c434b2a579f4809fbaefe4f5b8f87ab19818f1`; results must be checked before counting this increment as verified.
- **Plan 7 remains IN PROGRESS — NOT COMPLETE.** No production migration, deployment, live provider or external credential was used.


### 2026-12-04 Plan 7 — PostgreSQL audit persistence adapter (PR #76)

- Added migration `db/migrations/040_agent_authorization_audit.sql` with constrained minimal authorization-decision fields, owner/grant time indexes, and revoked PUBLIC UPDATE/DELETE/TRUNCATE privileges.
- Added `createPostgresAgentAuditWriter` using parameterized PostgreSQL inserts. It persists identifiers, capability, world/resource scope, decision, outcome and timestamp only; no prompts or message bodies. Storage failures propagate to the fail-closed audit-before-provider boundary introduced in PR #75.
- Added adapter tests for SQL parameter mapping, exclusion of conversation content, and database failure propagation. Added the test to the gateway activity test script.
- PR [#76](https://github.com/ukaeke-stack/uceno-social/pull/76) is draft/open/unmerged and stacks on PR #75. CI was triggered for the code head; completion must be verified before marking this increment CI-verified.
- **Not production-wired:** migration has not been applied; the adapter is not connected to the live HTTP/WebSocket gateway; database runtime-role grants and authenticated grant loading remain outstanding. No production writes or deployments were performed.
- Plan 7 remains **IN PROGRESS — NOT COMPLETE**.


### 2026-12-04 Plan 7 — persistent owner-scoped agent permission grants (next stacked increment)

- Added migration `db/migrations/041_agent_permission_grants.sql` for persistent agent grants with explicit owner, agent, world, capability, optional resource scope, expiry and revocation fields.
- Added a parameterized PostgreSQL store with create, owner-scoped load and owner-scoped revocation operations. The adapter requires the caller to provide an authenticated server-derived owner ID; it is not an authentication mechanism and must not be exposed directly to clients.
- Added tests for validation, parameterized persistence, owner isolation, idempotent active-only revocation and database failure propagation.
- Added the grant-store test to the gateway activity test command.
- This increment is stacked on PR #76 and remains unvalidated until CI completes. Migration 041 is not applied; no gateway dispatch integration, database role configuration, production writes or deployment are claimed.
- Plan 7 remains **IN PROGRESS — NOT COMPLETE**.


## 2026-12-04 intelligence engine checkpoint

- PR [#76](https://github.com/ukaeke-stack/uceno-social/pull/76) adds durable authorization audit persistence; PR [#77](https://github.com/ukaeke-stack/uceno-social/pull/77) adds owner-scoped agent permission grants and the PostgreSQL adapter. Both remain open/draft and stacked; migration 040/041 are not confirmed applied.
- PR #77 head `7c85c5d91e186ab5c81df9082620ed018a13675d` passed the observed GitHub Actions jobs: gateway tests, gateway build, Unity source validation, web app build and activity tests. This verifies that exact head only; subsequent commits require fresh CI.
- Added `agent-request-authorization.ts`: each request reloads the grant using the owner ID supplied by verified server context, evaluates agent/capability/world/resource scope, and writes the decision to the durable audit sink before returning permission. A failed audit write rejects the request. No process cache is used, so persisted revocation is observed on the next authorization check.
- Added tests for server-derived owner isolation, fresh grant reload/revocation, missing grants and audit failure. The helper is a reusable enforcement boundary, not yet wired into an HTTP/WebSocket AI route; current gateway JWT authentication is separate from AI agent request routing.
- **Outstanding:** add durable user consent records and consent revocation; wire this helper into actual AI HTTP/WebSocket handlers; verify authenticated agent identity and provider execution end-to-end. Migration 041 remains unapplied; no production deployment, provider activation or APK build.
- Plan 7 remains **in progress**. Do not mark the AI agent runtime complete until real request routing and consent enforcement are tested.


### 2026-12-04 Plan 7 — durable explicit agent consent (PR increment)

- Added migration `db/migrations/042_agent_consents.sql` for owner-, agent-, grant-, world- and capability-scoped consent, optional resource scope, consent version, expiry and revocation. Consent is a separate record; an existing permission grant does not imply consent.
- Added a parameterized PostgreSQL consent store with create, exact-scope active lookup and owner-scoped active-only revocation. The lookup is time-bounded and returns no record when consent is absent, expired, revoked or outside the requested scope. Database errors propagate; callers must fail closed.
- Added adapter tests for parameterized creation, invalid scope rejection, owner/agent/grant/world/capability lookup constraints, absent consent, database failure and revocation.
- This is persistence/source groundwork only. The consent store is not yet composed into `authorizeAuthenticatedAgentRequest`, no user-facing consent grant/revoke route exists, and migration 042 is not applied. Do not claim consent is enforced until the authorization boundary requires and tests an active consent record.
- PR is draft and stacked on PR #77. Plan 7 remains **IN PROGRESS — NOT COMPLETE**.


### 2026-12-04 Plan 7 — consent adapter CI correction

- PR #78's first CI run exposed an authoring defect in `agent-consent-postgres.ts`: SQL tagged-template delimiters had been committed with literal escape characters, causing TypeScript parse errors. Gateway tests, gateway build and activity tests therefore failed at compilation; the consent tests did not execute.
- Corrected the SQL template delimiters in commit `1f57840c9552feb43d806877aedaf16c3bcab3e1`. This is a source correction only. The rerun on the corrected head must pass before the adapter is counted as validated.
- The web-app workflow also failed; its specific error is being checked separately and must not be attributed to the consent adapter without evidence.
- PR #78 remains draft/open/unmerged. Migration 042 remains unapplied. Plan 7 remains **IN PROGRESS — NOT COMPLETE**.


### 2026-12-04 Plan 7 — mandatory consent enforcement

- Composed the PostgreSQL consent-store contract into `authorizeAuthenticatedAgentRequest`. An otherwise-valid permission grant is now insufficient: every action must also load an active consent matching authenticated owner, agent, grant, world, capability and optional resource scope.
- Added explicit `consent_required` denial and audit event for absent/expired/revoked/out-of-scope consent. Grant denials are evaluated first; consent is not queried for an already-denied grant.
- Consent-store errors propagate before audit/action execution (fail closed); audit-writer errors also prevent the caller from proceeding.
- Reworked authorization tests to cover active consent, absent consent, scope forwarding, repeated lookup/revocation, database failure, audit failure, and grant denial ordering.
- This is a reusable authorization helper, not yet a live gateway route. Callers must use this helper before any private-data read, provider invocation or side effect. No route integration is claimed.


### 2026-12-04 Plan 7 — authenticated AI runtime composition

- Added `generateAuthenticatedAgentText` as the provider execution path that composes persisted owner-scoped grant lookup, mandatory explicit-consent lookup, durable authorization audit, and provider-neutral text generation.
- The provider registry is not called unless both authorization records pass and the audit writer confirms persistence.
- Grant-store, consent-store and audit-writer failures propagate before provider invocation. The owner identity is taken only from the server-supplied authenticated context; extra client-supplied owner fields are ignored.
- Added tests for the positive path, missing consent, persistence failures, audit failure, and trusted-owner precedence.
- This closes the in-process execution composition gap, but does not authenticate HTTP requests or expose a live AI endpoint. A gateway route still requires a verified session integration and route-level abuse controls.


### CI correction — authenticated runtime decision narrowing

- CI on the prior head found a TypeScript union-narrowing defect: the denied branch of the authenticated authorization result exposed the full allow/deny decision union.
- Narrowed that branch to the explicit denied decision type. This is a compile-time contract correction; no authorization behavior was relaxed.
- The prior CI also reports the web-app ESLint configuration error `nextVitals is not iterable`, independent of the world-gateway TypeScript failure. It remains a separate repository build issue until verified/fixed.


### 2026-12-04 Plan 7 — CI verification on authenticated runtime head

- Re-ran and inspected all required workflow jobs for PR #78 head `28d1ea9c7b9114bb5e8a0d39a454cc2de5cc8587`.
- `UCENO World Gateway Tests` run `47413558301`: completed successfully; gateway test job passed.
- `World Gateway Activity Tests` run `47413558458`: completed successfully; TypeScript compilation and activity test job passed.
- `UCENO World Gateway and Unity Client` run `47413558581`: completed successfully; web app build, gateway build plus PostgreSQL fencing/process failover tests, and Unity source validation all passed.
- The previously observed `nextVitals is not iterable` web-build failure is not present in this head's successful web build. Do not carry it forward as a current blocker.
- These results verify the exact PR #78 head above only. PR #78 remains open/draft/unmerged, as do stacked PRs #75–#77. GitHub's mergeable flag is not merge approval and does not resolve dependency order.
- No migrations 040–042 were applied; no production deployment, provider activation, APK build, or live AI endpoint verification occurred.
- **Plan 7 remains IN PROGRESS — NOT COMPLETE.** The next critical dependency is identifying and verifying the actual social/mobile authenticated-session mechanism before adding an AI HTTP/WebSocket route. The existing gateway token is scoped to Unity clients and world membership; it is not yet accepted as general social-app authentication.


### 2026-12-05 Plan 7 — Social session bridge verification boundary

- Inspected the actual UCENO Social authentication implementation: `lib/session.ts` signs an HttpOnly `uceno_session` cookie using HS256 and `SESSION_SECRET`; `readSession()` verifies the signature, checks the subject against the users table, and rejects disabled or currently suspended accounts.
- Confirmed that the Social cookie is not a gateway bearer token. The world gateway separately uses `WORLD_TOKEN_SECRET` and issuer/audience claims for Unity world-client tokens. These credentials and token classes must not be conflated.
- Added `verifySocialSessionAssertion` as a gateway-side verifier for a dedicated, short-lived server-to-server assertion: HS256 only, issuer `uceno-social`, audience `uceno-agent-runtime`, exact `agent-runtime` scope, UUID subject and JTI, maximum 60-second lifetime, and strict expiry/age checks. Invalid assertions fail closed without exposing verification details.
- Added automated tests for valid assertions, wrong signing keys, wrong scope, malformed identities, overlong lifetime, expired/future-issued tokens, and malformed/oversized inputs. Included the test in the gateway activity test command so the normal gateway CI build compiles it and executes it.
- **Not yet integrated:** no Social API route mints this assertion after `readSession()`; no gateway HTTP route consumes it; no replay store/one-time JTI enforcement exists; no provider is reachable through this bridge. The verifier alone does not authenticate live AI requests.
- **Configuration dependency:** a gateway-side verifier must receive the same high-entropy `SESSION_SECRET` as Social, provisioned as a server-side secret in the gateway deployment. Do not add it to source control, client builds, or Unity configuration. Production secret provisioning is not performed by this change.
- Plan 7 remains **IN PROGRESS — NOT COMPLETE**. Next: implement a Social-side assertion issuer that calls `readSession()` first, then a gateway route with replay protection, request limits, and verified grant/consent/audit/provider composition. Do not activate providers or deploy migrations from this branch.


### 2026-12-05 Plan 7 — server-only Social assertion issuer foundation

- Added `lib/agent-session-assertion.ts` on the stacked issuer branch. It calls the existing `readSession()` function itself before minting, so the HttpOnly Social cookie is verified and the current user account status is checked before an assertion can exist.
- The assertion uses the gateway verifier's exact issuer (`uceno-social`), audience (`uceno-agent-runtime`), HS256 algorithm and `agent-runtime` scope. It carries the authenticated UUID subject, a fresh UUID JTI, and a 45-second expiry (shorter than the verifier's 60-second maximum).
- The module is marked server-only, reads only the existing `SESSION_SECRET`, and rejects missing/short secrets. It does not expose the Social cookie, accept a client-supplied user ID, or use the Unity world-token secret.
- **Integration remains intentionally incomplete:** no route or browser response exposes this assertion; no Social-to-gateway server proxy calls it yet; the gateway does not yet consume assertions or persist one-time JTIs. Do not wire a client-visible bearer endpoint. Next work must connect this issuer only through a server-to-server request path and add replay protection before any AI route can invoke providers.
- This is a source increment pending exact-head CI. No production secret was provisioned, migration applied, deployment made, provider enabled or APK built. Plan 7 remains **IN PROGRESS — NOT COMPLETE**.


### 2026-12-05 Plan 7 — one-time assertion replay persistence

- Added migration 043 for a UUID-keyed consumed-assertion table with owner, expiry and consumption timestamp. Duplicate assertion IDs are rejected by the primary key; PUBLIC mutation privileges are revoked. Expired-row cleanup is reserved for a separate maintenance role.
- Added an atomic PostgreSQL adapter using `INSERT ... ON CONFLICT DO NOTHING RETURNING`. A first consumption returns true; a duplicate returns false; invalid UUIDs/expired assertions fail closed; database errors propagate and must prevent request processing.
- Added tests for atomic insertion, duplicate replay rejection, invalid/expired inputs and database failure. Included the test in the gateway activity test command.
- **Not yet wired:** the gateway HTTP handler does not yet call this store. The verifier and replay adapter must be composed so verification happens first and JTI consumption happens before any grant/consent/audit/provider work. Migration 043 is not applied and database-role permissions are not configured.
- Exact-head CI is pending. No production database changes, deployment, provider activation or APK build. Plan 7 remains **IN PROGRESS — NOT COMPLETE**.


### 2026-12-06 Plan 7 — verified assertion consumption composition

- Added `consumeSocialSessionAssertion`, a gateway-side composition function that first verifies the dedicated Social assertion and then atomically consumes its JTI through the PostgreSQL replay-store interface.
- Owner identity is returned to trusted gateway code only after both verification and successful one-time consumption. Invalid and duplicate assertions return no authenticated identity; replay-store/database failures propagate so callers fail closed.
- Added tests proving verification precedes consumption, invalid tokens do not touch storage, duplicates are rejected, and replay-store outages prevent authentication. Included the tests in the gateway activity test command.
- **Still not an HTTP enforcement boundary:** the function is not yet wired into `server.ts`; no route currently consumes the Social assertion. It must not be treated as live AI authentication.
- PR #86 exact-head CI passed after correcting the replay adapter's postgres row-array generic. The new stacked PR remains subject to its own CI.
- No production migrations, secrets, provider integrations or deployments were changed. Plan 7 remains **IN PROGRESS — NOT COMPLETE**.


### 2026-12-06 Plan 7 — authorization audit schema alignment

- Static cross-check found a schema/decision-contract mismatch: the authorization helper emits `consent_required` when explicit consent is absent, but migration 040's audit-table CHECK constraint did not permit that decision code. A valid consent denial would therefore fail its audit insert and correctly block execution, but would also prevent the intended durable denial record.
- Added migration 044 to replace the audit decision-code constraint and include `consent_required`. The change is additive and does not alter existing audit rows or relax authorization.
- Migration 044 is not applied. Exact-head CI for the updated PR must pass before this increment is considered validated. No production database, deployment, provider or secret was changed.
- **Plan 7 remains IN PROGRESS — NOT COMPLETE.** The next major gap remains live gateway HTTP integration of verified Social assertion consumption, owner-scoped grants, mandatory consent, durable audit, abuse controls and provider execution.


### 2026-12-06 Plan 7 — Social authentication and authorization composition

- Added `authorizeSocialAgentAction` as a server-side composition boundary. It verifies the dedicated Social assertion and consumes its one-time JTI before it reads an owner-scoped grant, checks active consent, or writes an authorization audit record.
- The authenticated owner ID is derived only from the verified assertion. The action's grant, agent, capability, world and optional resource are passed into the existing grant/consent authorization boundary; no client-supplied owner ID is accepted by this composition.
- Added tests for execution order, invalid/replayed assertion short-circuiting, consent denial audit, and replay/consent/audit storage failures. Added the test to the gateway activity test command.
- This helper performs no provider call and is not wired to the HTTP server. It does not yet provide rate limiting, HTTP request parsing, endpoint-level authorization, or a live AI response. It is a testable security composition layer only.
- The audit schema mismatch for `consent_required` is addressed by migration 044, which remains unapplied.
- No production migration, secret, deployment, provider activation or APK build was performed. Plan 7 remains **IN PROGRESS — NOT COMPLETE**.


### 2026-12-06 Plan 7 — audit missing owner-scoped grant denials

- Closed a source-reviewed audit gap in `authorizeAuthenticatedAgentRequest`: a missing owner-scoped grant previously returned `invalid_grant` without writing a durable denial event.
- The denial now records the attempted grant identifier and action metadata together with the authenticated session owner identity. It does not create or imply a grant record; the existing append-only audit table has no grant foreign key and accepts the bounded identifier as an audit attribute.
- Audit-writer failure propagates, preserving fail-closed behavior. Added regression tests for persisted `invalid_grant` events and audit-storage failure.
- Source and tests updated on PR #88 head `070f57247ee2d9e1506734525d71a595dbff3720`. Exact-head CI evidence has not yet appeared in the workflow-run lookup; implementation is not marked CI-verified.
- No migration was applied, no production database/secret/deployment was changed, and no HTTP endpoint or provider was enabled. Plan 7 remains **IN PROGRESS — NOT COMPLETE**.


### 2026-12-06 Plan 7 — gateway enforcement boundary and admission control

- The Social assertion authorization composition is now wired to the internal `POST /internal/agents/authorize` gateway route. The route remains disabled unless `UCENO_AGENT_AUTHORIZATION_ENABLED=true` and a valid `SESSION_SECRET` are configured.
- The route requires JSON, caps the body at 16 KiB, rejects unknown fields and malformed/non-object JSON, and returns only authentication/authorization outcome fields. The signed assertion remains server-to-server; the route does not accept a client-supplied owner identity.
- Added bounded per-process fixed-window admission control keyed only by the TCP peer address (not `X-Forwarded-For`), allowing at most 30 requests per peer per minute and at most 4,096 tracked peer keys. Added unit tests and included them in the gateway activity test suite.
- This limiter is defense in depth only: it is process-local, not a distributed quota, and does not replace edge/WAF limits, global concurrency controls, usage budgets or billing controls.
- Exact-head CI for `ae9e5d276b5819986a759277b2e171685de3bd8c` is running; no pass is claimed yet. PR #88 remains open and draft.
- Migration 043/044, least-privilege database grants, secret provisioning and the explicit feature flag are not confirmed deployed. The endpoint must remain disabled until these prerequisites are independently verified.
- Provider execution is not connected to this route. No AI provider call, production migration, deployment, credential change or APK build was performed. Plan 7 remains **IN PROGRESS — NOT COMPLETE**.


### 2026-12-06 Plan 7 — exact-head HTTP enforcement verification (Run 16)

- Follow-up inspection confirms the internal `POST /internal/agents/authorize` route is present in `runtime/world-gateway/src/server.ts`; this supersedes earlier ledger statements that the composition helper was not wired to the HTTP server.
- Current PR #88 head: `c891f5d553c68c632b56a86b3755bcc3d825be0c`. Exact-head workflows `47625665096`, `47625665102`, `47625665158` and `47625665132` completed successfully: Home Interior Source Contract, World Gateway Tests, World Gateway Activity Tests, and World Gateway/Unity Client respectively.
- The Activity Tests job `146006441044` reports **224 passed, 0 failed, 0 skipped**. Gateway build, web build and Unity source validation also passed in the combined workflow.
- Source review confirms the route is disabled by default unless `UCENO_AGENT_AUTHORIZATION_ENABLED=true` and `SESSION_SECRET` is at least 32 characters. It rejects unknown request fields, requires JSON, enforces a 16 KiB body limit, does not accept an owner ID from the caller, and applies a bounded process-local limiter using the TCP peer address.
- **Remaining validation gap:** the current test suite covers the authorization composition and limiter, but no dedicated end-to-end HTTP test was found proving route-level status codes, disabled-by-default behavior, body-size enforcement, and request parsing. The limiter is process-local, so production edge/global throttling remains necessary.
- Migrations 043/044 remain unapplied; least-privilege production database grants, the dedicated secret value and feature-flag state have not been verified. Do not enable the route in production until those prerequisites and an HTTP integration test are completed.
- No production migration, secret, deployment, provider call, payment activation or APK build was performed. Plan 7 remains **IN PROGRESS — NOT COMPLETE**.


### 2026-12-06 Plan 7 — isolated HTTP enforcement and live request tests

- Extracted the internal `POST /internal/agents/authorize` request handling into `agent-authorization-http.ts`, with injected authorization dependencies so the real HTTP handler can be exercised without booting the world gateway or opening a production database connection.
- Rewired the gateway route to use that same handler; production authorization still uses the Social assertion verifier, one-time replay store, owner-scoped grant store, consent store and durable audit writer.
- Added live Node HTTP tests for disabled-by-default behavior, minimum secret length, JSON content type, malformed JSON, unknown/client-supplied owner fields, body-size limits, TCP-peer rate limiting (ignoring `X-Forwarded-For`), authentication failure, authorization denial, successful authorization and bounded dependency-error responses.
- Included the HTTP tests in the gateway activity test command. Exact-head CI for the resulting commit is running; no pass is claimed until all required checks finish.
- This is HTTP-boundary test coverage, not proof of production readiness. Migrations 043/044, least-privilege production database grants, distributed throttling/concurrency/usage limits and provider safety controls remain outstanding. Keep the endpoint disabled in production until those prerequisites are verified.
- No production migration, secret change, deployment, provider call, payment activation or APK build was performed. Plan 7 remains **IN PROGRESS — NOT COMPLETE**.


### 2026-12-06 Plan 7 — enforce HTTP method at the authorization boundary

- Added an explicit POST-only guard inside the isolated authorization handler itself, returning 405 with an Allow: POST header for other methods. The gateway router already dispatches only POST; this adds defense in depth for alternate mounts and direct handler use.
- Added a live HTTP regression test proving GET requests do not invoke the authorization dependency.
- This source change is not yet CI-verified. Endpoint remains disabled in production; migrations 043/044, least-privilege DB grants, distributed throttling/concurrency and provider safeguards remain outstanding. No production settings or data changed.


### 2026-12-06 Plan 7 — bound HTTP authorization identifiers

- Tightened the isolated gateway HTTP boundary to reject blank or over-256-character grant, agent, world and resource identifiers before invoking the authorization composition. The capability field must match the explicit supported capability set; blank assertions are rejected at the boundary.
- Added live HTTP regression coverage for blank identifiers, overlong identifiers, unknown capabilities and blank assertions. Tests assert the authorization dependency is never invoked for these malformed requests.
- This complements the existing 16 KiB request-body ceiling: a small body is not automatically a semantically valid request. The downstream composition retains its own independent validation.
- Source and tests are committed on PR #88; exact-head CI is pending. Production migrations 043/044, least-privilege database grants, distributed rate/concurrency controls, edge quotas and provider execution safeguards remain outstanding. The endpoint remains disabled in production.


### 2026-12-06 Plan 7 — bounded HTTP request-body deadline

- Added a total request-body receive deadline to the isolated agent-authorization HTTP boundary (10 seconds by default, bounded to 100–60,000 ms for controlled deployments/tests). Requests that do not finish transmitting within the deadline receive HTTP 408 with a generic error and the connection is closed after the response.
- Added a live HTTP regression test that sends a partial JSON body and verifies the timeout response is returned without invoking authorization.
- Ensured the deadline timer is cleared on both successful body completion and stream errors. The existing 16 KiB body ceiling remains enforced independently.
- Exact-head CI for this change is pending. This is an application-level request deadline, not a substitute for reverse-proxy header/body timeouts, connection limits or distributed abuse controls.
- The process-local rate limiter remains non-distributed. Global concurrency controls, usage budgets, provider execution safeguards, production migrations 043/044 and least-privilege database grants remain outstanding. Endpoint remains disabled in production; no production configuration or data was changed.

### 2026-12-06 Plan 7 — shared PostgreSQL authorization rate limits

- Replaced the process-local HTTP admission limiter with an asynchronous shared-store adapter backed by PostgreSQL. A single atomic INSERT ... ON CONFLICT ... DO UPDATE counter enforces the 30-request/60-second fixed window across gateway processes sharing the database.
- Only HMAC-SHA256 peer-key hashes are persisted, derived with the gateway token secret; raw TCP peer addresses are not stored. Forwarded headers remain untrusted and are not used for identity.
- Counters saturate at 31 to avoid unbounded integer growth. A bounded cleanup task removes up to 500 stale keys per minute after the authorization feature is explicitly enabled; it is disabled otherwise.
- Shared-store failures propagate to the HTTP boundary and return service-unavailable behavior instead of being misreported as client rate limiting. Added unit coverage for key pseudonymization, invalid inputs and store failure behavior.
- Added migration 045 for the rate-limit table and cleanup index. The gateway now depends on migration 045 and database permissions for that table in addition to the prior authorization migrations. These migrations and grants have NOT been applied or verified in production; keep the feature flag disabled until that work is confirmed.
- This provides shared request-rate admission control, not a complete distributed concurrency semaphore, edge/WAF quota or per-user billing budget. Those remain separate requirements. Exact-head CI is pending.

### 2026-12-07 Plan 7 — shared distributed authorization concurrency control

- Added a PostgreSQL lease-backed concurrency admission layer around the internal agent authorization HTTP handler. Each request must atomically reserve one global slot and one TCP-peer slot before the body is processed; both are released in the handler finally block after success, denial, malformed input, timeout or dependency failure.
- Acquisition serializes both scope keys in deterministic order using PostgreSQL transaction-scoped advisory locks, expires stale leases before counting, then inserts both lease rows in one transaction. This prevents concurrent gateway processes from independently oversubscribing the same global or peer capacity.
- Current limits: 100 concurrent authorization requests globally and 10 per TCP peer. Leases expire after 120 seconds to recover capacity after process loss; successful request paths release immediately. A bounded cleanup job removes up to 500 expired lease rows per minute when the feature is enabled.
- Scope identifiers are keyed HMAC-SHA256 values; raw peer addresses are not persisted. Shared-store errors propagate to the HTTP boundary and fail closed with service-unavailable behavior; saturated scopes return HTTP 429. Added adapter and HTTP tests for saturation, pseudonymization, lease idempotence/release, and failure paths.
- Added migration 046 for the shared lease table and indexes. The feature flag prerequisite now names migrations 043–046. None of these migrations or grants has been applied or verified in production; keep authorization disabled until schema and role permissions are confirmed.
- The concurrency cap is lease-based rather than a database connection-pool cap. It does not replace reverse-proxy connection limits, trusted-proxy configuration, edge/WAF protections, user-level budgets or billing controls. The 120-second lease TTL is a recovery bound; an operation exceeding that duration could outlive its lease and needs a separately enforced overall request/authorization deadline before production enablement.
- Exact-head CI is pending. PR #88 remains draft and unmerged. No production data, migration, secret, deployment or provider activation was changed.


### 2026-12-07 Plan 7 — authorization response deadline with lease-safe timeout

- Added a configurable authorization wait deadline to the internal HTTP boundary (15 seconds by default; accepted range 100–60,000 ms). Expired requests receive a generic HTTP 504 response.
- The authorization pipeline currently does not expose cancellation for all PostgreSQL operations. To avoid freeing shared concurrency capacity while work is still running, the handler transfers lease-release responsibility to the underlying authorization promise and releases the lease only after that promise settles.
- Added HTTP regression tests proving the 504 response is returned, the lease remains held during late work, and the lease is released after the work settles; invalid timeout configuration is rejected.
- This is a bounded client wait and safe concurrency-accounting improvement, NOT a hard execution kill. A database-side statement/transaction timeout and cancellation-aware store contract are still required before production activation. Reverse-proxy deadlines and shutdown/drain handling remain separate safeguards.
- Changes are on the dedicated draft branch feature/uceno-agent-authorization-deadline; CI has not yet run on this new head. No production migrations, secrets, deployments or provider execution were changed. Authorization remains disabled.


### 2026-12-09 Plan 7 — renew distributed authorization concurrency leases

- Added automatic lease renewal while an authorization operation is still active. The shared limiter renews at a 30-second cadence against the existing 120-second lease TTL; renewal stops before the lease is released.
- The PostgreSQL renewal updates only unexpired rows for the lease and succeeds only when both global and per-peer scope rows are present. Expired or partially missing leases are reported as renewal failures rather than silently treated as healthy.
- Added deterministic timing-configuration validation and an adapter test proving active leases renew and stop renewing after release.
- This reduces the risk that legitimate long-running work outlives its concurrency accounting window. It does not provide hard cancellation: database-side statement/transaction deadlines, cancellation propagation, bounded shutdown/drain, and operational alerting for renewal failures remain required. A database outage can still prevent renewal; the feature remains disabled until production prerequisites and failure behavior are verified.
- Source changes are on `feature/uceno-agent-authorization-lease-renewal`, stacked on the unvalidated HTTP deadline PR #93. Exact-head CI has not run yet. No production migration, secret, deployment, provider execution or APK build was performed.


### 2026-12-09 Plan 7 — bounded graceful drain for agent authorization

- Added a drain lifecycle to the internal agent-authorization HTTP handler. Once draining starts, new requests receive HTTP 503 with a stable `agent_authorization_draining` code.
- The drain waits for active authorization handler operations, including operations whose client response already timed out. Such operations continue holding their distributed concurrency lease until the underlying authorization promise settles.
- SIGTERM now stops accepting connections, closes world-player sockets, waits up to 10 seconds for authorization drain, and only then releases instance ownership and closes the PostgreSQL pool.
- Added tests for rejection during drain, waiting for timed-out work, successful completion, and invalid drain timeout configuration.
- This is bounded shutdown coordination, not a substitute for PostgreSQL statement deadlines or hard query cancellation. If the drain deadline expires, the process logs the condition and proceeds with bounded pool shutdown; outstanding database work may still be interrupted by process termination and its lease will expire naturally. Production authorization remains disabled pending the complete database execution/cancellation gate.
- Changes are on `feature/uceno-agent-authorization-graceful-drain`, stacked on PR #111. Exact-head CI has not run yet; no production configuration or APK build was changed.


### 2026-12-09 Plan 7 — PostgreSQL-side authorization statement deadlines

- Separated authorization grant, consent, replay-consumption and audit queries onto a dedicated PostgreSQL pool. The shared world-gateway pool retains its existing execution policy; authorization timeouts cannot silently change simulation, relay, persistence or ownership queries.
- Configured PostgreSQL startup parameters on the dedicated pool: `statement_timeout = 5000ms` and `idle_in_transaction_session_timeout = 5000ms`. PostgreSQL enforces the statement deadline server-side and cancels an overlong statement; the idle-transaction limit bounds abandoned transactions.
- Confirmed the runtime dependency is `postgres@3.4.9`. This version does not expose the newer `query_timeout` or `AbortSignal` query API, so neither is used or claimed. The server-side statement deadline is the compatible execution bound for this dependency.
- The authorization pool is closed on process fencing, startup/restore failure and SIGTERM shutdown. Authorization remains disabled in production.
- Remaining limitations: these are per-statement limits, not one end-to-end database transaction budget; they do not guarantee cancellation if the network/proxy stops responding, and cooperative cancellation between authorization stages is still required. Verify that the production Neon connection path accepts both startup parameters and run live PostgreSQL timeout/cancellation tests before enabling the feature. No production migration, secret, deployment, provider execution or APK build was performed.
- Source changes are on `feature/uceno-agent-postgres-statement-deadlines`, stacked on PR #112. Exact-head CI is pending.


### 2026-12-10 Plan 7 — rate limiter pool correction and exact-head validation

- Review of the dedicated-pool diff found the authorization rate-limit counter still using the general world-gateway pool. Routed that query to `agentAuthorizationSql` as well; rate limiting, concurrency leases, cleanup, replay, grants, consent and audit now all use the authorization pool.
- Exact-head CI for the preceding `9641aaac30c3808e88bb4e0eed30b908b4969078` revision completed successfully across gateway tests, activity tests, gateway/Unity build and home-interior source contract. The pool correction is a newer commit and requires its own exact-head CI run.
- The existing workflow's PostgreSQL tests cover fencing/failover and authorization stores, but no test yet proves `statement_timeout` cancellation and connection reuse on the dedicated pool. Add that integration coverage before considering the deadline gate complete.
- Production Neon startup-parameter compatibility, full dependency-branch reconciliation and end-to-end authorization deadline/cancellation remain unverified. Authorization remains disabled; no production changes or APK build.


### 2026-12-10 Plan 7 — PostgreSQL deadline integration coverage added

- Added a PostgreSQL-backed integration test to the existing CI suite. It verifies the authorization pool receives the configured server-side statement and idle-transaction limits, an over-deadline `pg_sleep` is cancelled with PostgreSQL SQLSTATE `57014`, the authorization connection remains reusable, and the general world pool retains its independent default timeout and can execute a longer statement.
- Added the test to `npm run test:activity`, which runs against the workflow's PostgreSQL 16 service when `TEST_DATABASE_URL` is present. CI execution on the latest commit is pending; this is not yet a passing test result.
- Neon production compatibility and the full authorization request deadline/cancellation chain remain separate operational gates. Production authorization stays disabled.


### 2026-12-10 Plan 7 — authorization PostgreSQL deadline test passed

- Exact PR #113 head `da5c6e6f5a50c36a141a5325291dd66d7ca368de` completed all four required workflows successfully: World Gateway Tests, World Gateway Activity Tests, World Gateway and Unity Client, and Home Interior Source Contract.
- The PostgreSQL 16-backed activity suite executed the new authorization deadline integration test (not skipped): `ok 50`. It verified the authorization pool's statement and idle-transaction timeout settings, server cancellation of `pg_sleep` (SQLSTATE 57014), connection reuse after cancellation, and independent behavior of the general world pool.
- Activity suite totals: 248 passed, 0 failed, 0 skipped. Gateway build/fencing/failover tests and Unity source validation also passed.
- This validates the tested postgres-js configuration against PostgreSQL 16. It does not yet prove Neon/proxy compatibility or enforce one end-to-end authorization budget across multiple statements and network waits.
- PR #93 remains open/draft and has no workflow runs associated with its current head `2b92791bbdb3e9dca9ae72c5ab3030ac64da3c4b`. Do not treat mergeability as validation. No PRs merged; production authorization remains disabled.


### 2026-12-10 Plan 7 — Neon pooled-connection compatibility review

- Reviewed Neon’s current connection-error guidance against the new authorization-pool startup configuration. Neon documents that pooled PgBouncer connections reject startup parameters outside its supported set; the supported set includes `application_name`, but not `statement_timeout` or `idle_in_transaction_session_timeout`. Therefore the current dedicated-pool startup configuration is **not safe to assume compatible with a Neon pooled connection string**.
- The PostgreSQL 16 CI integration test proves server behavior on a direct PostgreSQL test service only. It does not establish that the production Neon URL is direct or that Neon’s pooler will accept these parameters. Do not enable authorization against a pooled URL with this configuration.
- Required resolution before activation: verify the production connection mode without exposing credentials; either provide a separately managed direct Neon URL for the authorization pool (with bounded pool size and connection-budget review), or redesign the stores so each operation applies transaction-local limits through a supported pooled-connection path and test that exact path. Do not weaken or silently drop the timeout settings.
- The 5-second `idle_in_transaction_session_timeout` also needs workload testing because PostgreSQL terminates sessions that remain idle inside a transaction beyond that limit. Keep transactions short and verify this does not interrupt legitimate authorization transactions.
- This is a deployment compatibility blocker, not a CI failure. No Neon connection was attempted, no secrets were read or changed, no production migration/deployment occurred, and authorization remains disabled.


### 2026-12-10 Plan 7 — refine Neon timeout remediation

- Correction to the preceding compatibility note: switching from Neon pooled to direct connection is **not by itself a verified fix**. Neon documentation confirms pooled PgBouncer rejects unsupported startup parameters. A currently open Neon issue also reports timeout GUCs supplied through driver startup configuration not taking effect on both direct and pooled Neon endpoints; the issue discussion attributes this to the Neon proxy's startup-parameter forwarding. Treat direct-endpoint startup configuration as unverified until tested against the actual project.
- Preferred implementation direction: give the authorization pool a separate least-privilege PostgreSQL login role and a separate `AGENT_AUTHORIZATION_DATABASE_URL`; configure role-level defaults for `statement_timeout = '5s'` and `idle_in_transaction_session_timeout = '5s'` with `ALTER ROLE ... SET`. PostgreSQL applies role defaults at login, and Neon documents role-level configuration for idle-in-transaction timeout. This avoids relying on unsupported client startup parameters and isolates the limits from the general world-gateway pool.
- Required runtime gate: when agent authorization is enabled, fail startup unless the dedicated URL is present; connect through that exact URL and verify `SHOW statement_timeout` and `SHOW idle_in_transaction_session_timeout` return the intended values before accepting traffic. Also test an over-deadline query and connection recovery through the same Neon endpoint/role. Do not log the URL or credentials.
- This direction still needs implementation, least-privilege grants for migrations 040–046, Neon verification, and CI tests. It is not yet implemented. Keep the current startup-parameter configuration out of production and keep `UCENO_AGENT_AUTHORIZATION_ENABLED` disabled.
- Sources reviewed: Neon connection errors and pooling documentation; PostgreSQL `ALTER ROLE` and client timeout documentation. The Neon proxy timeout issue remains open as of this review. No production database, secret, deployment, or APK was changed.


### 2026-12-12 Plan 7 — Neon-safe role-level authorization deadlines

- Replaced authorization-pool startup timeout parameters with a dedicated `AGENT_AUTHORIZATION_DATABASE_URL`. When authorization is enabled, startup now fails if this separate login URL is missing or identical to the world-gateway `DATABASE_URL`.
- The dedicated authorization login must receive PostgreSQL role defaults for `statement_timeout = '5s'` and `idle_in_transaction_session_timeout = '5s'` through `ALTER ROLE ... SET`. Before acquiring instance ownership or listening, the gateway checks `pg_settings` and fails closed unless both values are exactly 5000 ms.
- Added `docs/UCENO_AGENT_AUTHORIZATION_DATABASE.md` with a dedicated-role setup and narrowly scoped grants for migrations 040–046. The role is not a table owner and receives no audit update/delete or broad schema privileges.
- Reworked the PostgreSQL integration test to set role-level defaults, open a new authorization connection, verify server-side cancellation and connection recovery, and confirm an already-open world-gateway session retains its independent timeout behavior.
- This change addresses the Neon startup-parameter compatibility risk identified in the prior review. It does not prove production Neon behavior; the actual `uceno/neondb` endpoint, dedicated login, grants, and timeout cancellation still require live verification. No production secret, role, migration, deployment, or provider activation was changed.
- Branch: `feature/uceno-agent-neon-role-timeouts`, stacked on PR #113. Keep draft until exact-head CI and full dependency-chain review pass. Production authorization remains disabled.


### 2026-12-12 Plan 7 — enforce distinct PostgreSQL login identity

- Closed a security gap in PR #119: different connection URL strings do not prove that connections authenticate as different PostgreSQL roles.
- Added a startup identity check using `session_user` and `current_user` from both the world and authorization pools. Startup fails if both sessions use the same login or if the authorization login has switched roles.
- Added regression tests for valid distinct roles, same-role/different-URL configuration, role switching, and missing identity values.
- This is source-level enforcement only. Exact-head CI, actual Neon login/grant verification, and full dependency-chain validation remain outstanding. Production authorization remains disabled.


### 2026-12-12 Plan 7 — production database readiness inspection

- Read-only inspection was performed against the explicitly selected `uceno` project's default `production` branch and `neondb` database.
- The database currently exposes only the `public` application schema and 22 social tables. No virtual-world agent authorization tables or related world tables were found in the inspected table inventory.
- No PostgreSQL roles matching `%agent%` or `%world%` were found. The inspected owner session reported `statement_timeout = 0` and `idle_in_transaction_session_timeout = 5min`; these are not the dedicated authorization-role deadlines.
- Therefore migrations 040–046 and the dedicated authorization login/grants are not verified as deployed on this production database. Do not run the role grants or enable authorization until the required migrations and world schema are present and independently reconciled against the intended release.
- Inspection was read-only. No role, grant, migration, secret, or application setting was changed.
