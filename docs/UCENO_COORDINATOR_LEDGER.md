# UCENO full-roadmap coordinator ledger

**Last verified:** 2026-11-29  
**Scope:** Preserve the complete UCENO Social and persistent Virtual World roadmap. This ledger changes execution order only; it does not reduce scope.

## Status key

- **Source implemented:** code or content-pipeline source exists; runtime behavior is not thereby verified.
- **CI verified:** the named automated checks passed on the cited commit.
- **Integration verified / deployed / device verified:** use only when direct evidence exists.
- **Blocked / pending:** the evidence or prerequisite is still missing.

## Requirement ledger

| Workstream / requirement | Current status | Evidence | Blocker / dependency | Next action |
|---|---|---|---|---|
| **1. Nine-city imported art** — 108 distinct city prefabs, nine provenance manifests, nine city HDRIs, 36 district scenes, city-specific landmarks/interiors | **BLOCKED; acquisition in progress** | Nine-City Imported Art Release Gate run `46241628253` failed with 117 missing items: nine `source-manifest.json` files and 108 configured prefab files. Acquisition run `46241628191` / run number 522: 3D Valley discovery passed; strict screening test step failed; Tevy step skipped; 3DAssets.dev discovery was still running at last check; acquisition/audit steps had not started. No artifact was available. | No qualifying imported city prefab sets or manifests. Catalogue results are not acquired assets. | Let the active run finish without replacing it; inspect its logs and artifact; diagnose the screening-test failure; acquire and verify actual GLBs, licence/provenance, textures and LODs; then perform Unity import and human visual review. Never create placeholder prefabs/manifests. |
| **2. Unity and content delivery** — Unity scenes, humanoid rig/animation, Addressables, automatic on-demand delivery, caching/retry, Android lifecycle | **SOURCE IMPLEMENTED; EDITOR / DEVICE UNVERIFIED** | Unity client, scene pipeline, content-delivery and source-contract checks exist in PR #38. Nine city HDRI files and provenance records are present in that branch inventory. | No verified Unity Editor import/compile, nine-city scene export, Addressables publication or Android device run. Unity licence/workstation remains unverified. | When a licensed Unity workstation is available, import genuine assets, run Editor gates, build 36 additive scenes and registry, publish versioned Addressables and test automatic download/cache/retry on Android. |
| **3. World platform and multiplayer** — gateway, sessions, authority, instances, fencing, reconnect/failover, proximity systems | **SOURCE + SELECTED CI VERIFIED; LIVE RUNTIME UNVERIFIED** | On PR #38 head `e2e3159198e815404d3dfd8c160280569dbbe89d`, gateway tests, activity tests, world-entry source contract and several Unity source checks passed. PRs #56 and #57 each had all three relevant gateway/activity/client workflows pass. | No production gateway deployment, production migrations, multi-host telemetry or physical-device multiplayer test. | Continue integration tests; after migration review and authorized infrastructure setup, validate reconnect, stale-host fencing and multi-device sessions against deployed instances. |
| **4. Social, audio and experiences** — shared identity/social graph, messaging/calls, spatial voice, activities/events, quests, AI citizens | **PARTIAL; DEVICE / END-TO-END VERIFICATION PENDING** | Existing UCENO Social identity and social features remain the integration base. Activities Hub PRs #53–55 are open. Team invitation PR #56 and reconnect clue restoration PR #57 passed their cited CI workflows. | Android call/audio lifecycle, live spatial voice, full activity gameplay, AI citizen behavior and cross-product device flows are not verified by those source checks. | Integrate each experience through the existing account/social graph; validate call/audio lifecycle, permissions, moderation and reconnect on devices. |
| **5. Economy, creator and governance** — Earned vs Purchased Credits, rewards, marketplace, creator tools, Paystack and escrow controls | **SOURCE PARTIAL; MIGRATION / TEST INTEGRATION BLOCKED** | Team reward integrity PR #58 failed all three associated workflows. Its gateway-test log reports missing relation `virtual_world_treasure_team_members` in the test database. | Treasure migrations 037–043 remain unapplied to production; the CI test database must apply the required branch migrations in order. Paystack live configuration remains deferred and escrow remains disabled. | Repair migration setup in the test harness; verify reward conservation, idempotency, finite supply and concurrency before considering any production migration. Keep Paystack and escrow disabled. |
| **6. Platform, backend and release quality** — APIs, schema, security, observability, accessibility, localization, web/mobile/desktop/VR readiness | **PARTIAL; RELEASE NOT AUTHORIZED** | PR #51 head `c9db905b01719926a59b909a261951f1e97b0719` has a successful UCENO CI run. PR #50 manifest-validation workflow passed, while its UCENO build job failed. PR #49 city-discovery policy workflow passed, while its UCENO build job failed. | No production deployment or migration authorization. Some feature branches still carry older CI configuration. | Reconcile branch CI fixes without triggering APK builds; continue backend and accessibility/security work behind existing safeguards. |
| **7. Verification and requirement audit** — independent tests, asset-pipeline tests, regression, ledger evidence | **INCOMPLETE** | Active city-acquisition screening test command failed: `python -m unittest discover -s scripts/tests -p "test_*city_architecture*.py"`. The 3D Valley discovery command completed successfully. | The active acquisition job had not completed; its failure logs and final artifact were unavailable at last check. The nine-city art gate remains red. | Inspect the completed acquisition job log and artifact; fix the exact failing test; rerun the acquisition and imported-art gates. Promote no status without evidence. |

## Latest observed feature heads

| PR | Head commit | Observed state |
|---|---|---|
| #38 city / Unity foundation | `e2e3159198e815404d3dfd8c160280569dbbe89d` | Open, draft; acquisition workflow still running; imported-art gate failed |
| #51 web build / CI safeguard | `c9db905b01719926a59b909a261951f1e97b0719` | Open, draft; UCENO CI passed |
| #56 team invitations | `3a6a361d0f752d49ccbe66e75fb4b7250fa9ff85` | Open, draft; three relevant workflows passed |
| #57 reconnect clue restoration | `11397f2fac6c15196ba7d0c97d3b0f9837b7aa43` | Open, draft; three relevant workflows passed |
| #58 reward integrity tests | `84934138bb16ad558ccec3892c45b9ff45a72004` | Open, draft; three workflows failed; test DB schema dependency identified |

## Coordinator throughput baseline

- First timestamped scheduled coordinator run recorded: **2026-11-29**, observed duration **3m 26s**.
- Daily observed runtime begins with this run; earlier scheduled/manual runtime telemetry is unavailable, so the historical baseline is incomplete.
- This run changed no product source files and added/changed no tests. It identified the current nine-city blocker and preserved the active acquisition run for completion.
- Do not infer continuous 24-hour work from scheduled runs.

## Non-negotiable release controls

No PR merge, deployment, production migration, secret change, APK build, payment activation, escrow activation, Unity Editor compilation, Addressables publication or Android/device verification is authorized by this ledger. Paystack remains deferred; escrow remains disabled. Full product scope remains intact.
