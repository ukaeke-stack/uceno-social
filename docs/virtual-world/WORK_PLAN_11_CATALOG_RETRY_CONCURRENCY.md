# Work Plan 11 — catalog recovery and concurrency audit

Date: 2026-12-12

## Scope

Continue the Addressables lifecycle work in PRs #101 and #102. This increment records the failure/recovery and concurrency contracts that source-level checks cannot prove. It does not change catalog endpoints, profiles, bundle publication, APK configuration, production infrastructure, databases, or secrets.

## Current source findings

- InitializeRoutine is single-flight within one WorldContentDelivery instance: callers arriving while initializing is true wait for the in-progress result.
- Same-label download requests are coalesced through ensureInProgress and ensureWaiters.
- Dependency download attempts are bounded by maxAttempts; retries use realtime backoff. A failed attempt is not added to readyLabels.
- Remote catalog load, catalog-check, and catalog-update failures return a failure and reset initializing. A later caller can start initialization again.
- Catalog operations now have explicit pending-handle ownership and shutdown release paths across PRs #101 and #102.
- Catalog refresh is not automatically retried inside the same initialization call. Recovery currently requires a later caller to retry initialization/content ensure. This is intentional to avoid silently hiding a prolonged outage behind a long startup wait, but must be verified in the actual client UX.
- readyLabels is an in-memory session set. Persistent downloaded bundle caching is Addressables-managed and must be verified independently; the session set is not proof of disk-cache integrity.

## Required regression acceptance

1. Start two or more EnsureContent requests for the same label in the same frame. Verify one location lookup/size check/download occurs and every callback receives the same terminal result exactly once.
2. Start requests for two different labels concurrently. Verify neither overwrites the other's pending size/dependency handle tracking.
3. Trigger simultaneous initialization through startup, preload, and content ensure. Verify only one Addressables initialization/catalog load/check/update sequence runs and all waiters receive its result.
4. Fail the remote catalog load. Verify the initialization callback fails, all operation handles are released, initialized remains false, and a later explicit retry can succeed after connectivity is restored.
5. Fail CheckForCatalogUpdates. Verify its handle is released, initialization remains false, and a later retry re-runs the catalog check.
6. Fail UpdateCatalogs. Verify both update and check handles are released exactly once, initialization remains false, and a later retry succeeds without duplicate locator or leaked-handle behavior.
7. Interrupt a dependency download. Verify the label is not marked ready, the operation handle is released after completion, and a later retry rechecks size/cache state before downloading again.
8. Destroy the component during each of: initialization, remote catalog load, catalog check, catalog update, size lookup, and dependency download. Verify pending handles remain owned until completion and are released once.
9. Recreate the component after an outage and retry. Verify no stale initializing state or stale callback is carried into the new instance.
10. Run the same tests with a successful cached download. Verify no network transfer is repeated and no quality/content profile is changed.

## Evidence boundaries

- PR #101 and PR #102 source diffs add lifecycle ownership for the catalog load, initialization, catalog check, and catalog update operations.
- GitHub Actions on PR #102 head 746561f85690df4dbc38bac5a1ec8139d9b5210c passed: UCENO content delivery source checks (run 1269) and UCENO World Gateway and Unity Client (run 3012).
- These CI runs are repository source/gateway checks. They do not prove Unity Editor compilation, Addressables runtime behavior, network outage recovery, persistent cache integrity, Android memory/storage behavior, APK size, or device performance.
- All runtime acceptance items above remain open until exercised in Unity Editor and on a physical Android device.

## Gate

Keep PRs #101–#103 draft and unmerged until their stacked diff is reviewed together, source CI is green on the final head, and the Unity Editor/device acceptance suite has evidence. Do not claim Work Plan 11 complete based on source-contract CI alone.