# EDUCORE integration baseline — UCENO repository audit

**Audit date:** 2026-12-23
**Repository:** `ukaeke-stack/uceno-social`
**Default branch inspected:** `main`
**Purpose:** Record the evidence available before EDUCORE implementation so existing UCENO work is preserved and dependencies are not assumed.

## 1. Repository baseline

- Repository is public and the default branch is `main`.
- The linked GitHub connection reports admin, maintain, pull and push permissions.
- Root project is Next.js 15 / React 19 / TypeScript with Capacitor Android integration.
- The repository uses `@neondatabase/serverless` and PostgreSQL migrations under `db/migrations`.
- Existing root package scripts include build, lint, smoke test and Capacitor Android sync.
- Existing architecture documentation recommends a modular monolith with PostgreSQL and shared API/domain boundaries.

## 2. Unity baseline and open work

The `main` branch currently contains a small Unity source footprint under `unity/UCENOVirtualWorld`, including avatar conversation coordination code and tests. The extensive Virtual World city, gateway, content delivery and interaction work is represented in open feature pull requests and branches rather than all being present in the inspected main-branch Unity tree.

Important observed open work includes:
- **PR #38 — Build UCENO realistic Unity city scene foundation:** open and draft. Its description includes a city/Unity foundation, world platform APIs, migrations and Addressables-related work, but explicitly states Unity Editor compilation, Android device testing, several migrations and runtime/deployment checks remain outstanding.
- **PR #45 — Fix stable Unity interactable identity generation:** open and draft; Unity Editor compilation remains required.
- **PR #46 — Harden daily mission and treasure progress validation:** open and draft; its description requires latest-head CI and Unity/device verification and states migrations 037–043 remain unapplied.
- Other open work is stacked on feature branches. Do not treat it as merged or as part of `main` until the PR dependency graph and merge status are verified.

This means EDUCORE must not directly depend on unmerged branch-only code. The integration contract should be designed to reuse the existing UCENO world/session/content systems once their approved work is integrated. EDUCORE's standard web/mobile learning path can proceed independently.

## 3. CI observations

The latest workflow-runs endpoint inspected returned runs dated 2026-12-16. Several runs on `feature/uceno-agent-neon-role-timeouts` failed in World Gateway and Activity workflows, while the Home Interior source-contract workflow passed. Earlier runs on another branch showed successful gateway/activity tests.

These are branch-specific observations, not proof that `main` currently fails or passes all Virtual World workflows. A fresh CI run on the exact EDUCORE branch/commit is required before reporting validation.

## 4. Database and migration constraints

- Existing migrations 001–014 are visible on `main`.
- The coordinator ledger and PR #38 describe additional Virtual World migrations on unmerged branches; these are not confirmed part of the current main baseline.
- Do not create EDUCORE migration numbers by guessing around unmerged migration sequences.
- Before any EDUCORE schema work, inspect the current migration list, migration runner, user/profile tables, role model, database test harness and all open/stacked migration PRs.
- EDUCORE schema changes must be additive, isolated and tested on a disposable/test database first.
- No production migration is included or authorized by this audit.

## 5. Integration decisions

1. Keep EDUCORE under `docs/educore` and later an isolated application/domain module in this repository.
2. Reuse UCENO identity only after verifying the exact authenticated user and role contract in the current main code.
3. Do not create a second identity, profile or database.
4. Build a standard web/mobile learning path that does not require Unity.
5. Keep Unity integration behind stable lesson and content-manifest contracts.
6. Reuse existing Addressables/content-delivery infrastructure only after its code is merged and its runtime behavior is verified.
7. Do not edit existing player movement, camera, input, gateway or world-session systems merely to add EDUCORE.
8. Do not merge, rebase or modify unrelated open UCENO PRs as part of this EDUCORE foundation increment.

## 6. Immediate engineering next steps

1. Inspect exact current authentication/session and user-role implementation on `main`.
2. Inspect migration numbering and test harness, including how pending branch migrations are isolated.
3. Inspect existing app route conventions and API authorization helpers.
4. Define the EDUCORE course/lesson/process/assessment/progress domain contracts against those existing conventions.
5. Implement the first read-only course catalogue and lesson detail vertical slice, with tests.
6. Author and review the cassava cultivation pilot content before adding simulation-specific code.
7. Integrate Unity only after the actual merged Unity contracts are available.

## 7. Explicit non-claims

This audit does not claim:
- that the open Unity work is merged or runtime-ready;
- that Unity Editor compilation or Android device testing has passed;
- that the described Virtual World migrations are applied to production;
- that Addressables content delivery has been verified on device;
- that EDUCORE has been implemented or deployed;
- that a virtual practical assessment establishes real-world professional competence.

The first EDUCORE increment is documentation and architecture only. Application code, schema changes, Unity scenes and production operations remain subsequent, separately verified work.
