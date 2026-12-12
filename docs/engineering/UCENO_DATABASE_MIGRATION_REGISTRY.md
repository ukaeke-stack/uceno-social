# UCENO Database Migration Registry and Collision Reconciliation

**Status:** Investigation baseline — no migration renumbering or database changes authorized by this document.  
**Workstream:** Work Plan 19 (security engineering)  
**Repository:** `ukaeke-stack/uceno-social`

## Purpose

Prevent independently developed feature branches from assigning different SQL changes to the same numbered migration slot. A migration number is a global ordering key for the repository's migration runner and deployment history; it cannot safely be allocated independently on parallel branches.

This document records the repository state observed during the Work Plan 19 review. It is a collision inventory, not an approval to merge, execute, or reorder any migration.

## Observed baseline

The `main` branch tree at review time contained only:

- `db/migrations/001_social_features.sql` through
  `db/migrations/014_moderator_management.sql`.

The following open pull-request heads contained additional migration files. These are branch snapshots; they do not mean the migrations have been merged or applied to any database.

| Source | Branch / PR | Migration range observed |
|---|---|---|
| Session security | PR #91, `security/work-plan-19-session-revocation` | 046–048 |
| Virtual World / advertising | PR #108, `work-plan-20/immersive-advertising-emergency-broadcast` | 015–039, 044 |
| Virtual World / advertising v2 | PR #109, `work-plan-20/immersive-advertising-emergency-broadcast-v2` | 015–040 |
| Agent authorization | PR #119, `feature/uceno-agent-neon-role-timeouts` | 015–046 |
| Missions / treasure | PR #46, `fix/mission-treasure-policy-validation` | 015–036, 037–043 |

## Confirmed filename-level collisions

These are not merely gaps or speculative overlaps: different migration filenames occupy the same numbered slots on the inspected branch heads.

| Slot(s) | Competing migration names | Sources |
|---|---|---|
| 037 | `virtual_world_city_assignment.sql` vs `daily_missions_treasure_rewards.sql` | PR #108/#109 vs PR #46 |
| 038 | `virtual_world_last_location.sql` vs `treasure_distribution_and_private_routes.sql` | PR #108/#109 vs PR #46 |
| 039 | `virtual_world_entry_context.sql` vs `private_treasure_route_discoveries.sql` | PR #108/#109 vs PR #46 |
| 040 | `virtual_advertising_emergency_broadcast.sql`, `treasure_team_rewards.sql`, and `agent_authorization_audit.sql` | PR #109, PR #46, PR #119 |
| 041 | `treasure_collectible_inventory.sql` vs `agent_permission_grants.sql` | PR #46 vs PR #119 |
| 042 | `treasure_schedule_templates.sql` vs `agent_consents.sql` | PR #46 vs PR #119 |
| 043 | `virtual_world_city_assignment.sql` vs `agent_session_assertion_replays.sql` | PR #46 vs PR #119 |
| 044 | `virtual_advertising_emergency_broadcast.sql` vs `agent_audit_consent_decision.sql` | PR #108 vs PR #119 |
| 045 | `agent_authorization_rate_limits.sql` | PR #119 only in inspected heads |
| 046 | `user_sessions.sql` vs `agent_authorization_concurrency_leases.sql` | PR #91 vs PR #119 |
| 047–048 | `session_device_metadata.sql`, `login_attempt_throttling.sql` | PR #91 only in inspected heads |

PR #108 and PR #109 are separate versions of the advertising work and should not be treated as two independent features to merge. Their migration numbering differs (044 in #108 versus 040 in #109), so the chosen implementation must be established before allocating a final slot.

## Required reconciliation before merge or database execution

1. **Choose one authoritative feature implementation** where duplicate PRs exist. Record superseded PRs explicitly; do not combine their migration files by filename alone.
2. **Build the dependency graph** for every migration above by inspecting SQL references, application code, migration tests, and any required seed/data backfills. Number order alone is not proof of dependency order.
3. **Compare SQL contents and checksums**, not only filenames. Two same-number files may be different changes; a same-name file may also have diverged between branches.
4. **Allocate one globally unique sequence** after the selected dependency order is known. Update every reference in migration tests, deployment scripts, documentation, and PR descriptions in the same coordinated change.
5. **Preserve applied migration identity.** Never rename or rewrite a migration that may already have run in a shared environment without first checking that environment's migration ledger and defining a reviewed forward-only repair.
6. **Rebase dependent branches in a controlled merge train** and rerun the migration-number uniqueness guard plus isolated PostgreSQL integration tests against the final combined tree.
7. **Verify the production migration ledger and backups separately** before any production migration. This inventory does not authorize a production read, migration, deployment, or data change.

## Work Plan 19 implications

PR #91's session-security migrations 046–048 are not safe to merge as currently numbered while PR #119 allocates 046 to agent authorization and earlier slots 040–045 to other agent-security changes. The session implementation itself can continue to be reviewed and tested in isolation, but its migration sequence must be reconciled with the selected Virtual World, treasure, and agent-authorization dependency chain before merge.

The existing `main` branch remains at migrations 001–014 in this review snapshot. Do not infer that any branch-only migration has been applied to Neon or production.

## Acceptance criteria

- One canonical registry covers every migration intended for merge.
- Every migration has a unique final identifier, owner/workstream, source PR, dependency notes, and content checksum.
- No unresolved duplicate or conflicting migration numbers remain in the final integration branch.
- The migration guard and isolated PostgreSQL migration/integration suite pass on the combined branch.
- Production migration state is independently verified before any rollout.

## Content-identity spot checks

A second pass fetched the SQL blobs for representative conflicts. Git blob SHA values below are exact content identities (not hashes inferred from filenames):

| Slot / purpose | Branch file | Git blob SHA |
|---|---|---|
| 037 city assignment | PR #108 `037_virtual_world_city_assignment.sql` | `8dbead16efdea1e604d06695a9ac1e1418bf0718` |
| 043 city assignment | PR #46 `043_virtual_world_city_assignment.sql` | `8dbead16efdea1e604d06695a9ac1e1418bf0718` |
| 046 session registry | PR #91 `046_user_sessions.sql` | `184c19cdfb4deb5e583f0ef54fd543a02eab980f` |
| 046 agent concurrency leases | PR #119 `046_agent_authorization_concurrency_leases.sql` | `d994780f113040e449a0ab056fe1f0a9af50ec6c` |
| 040 advertising (v2) | PR #109 `040_virtual_advertising_emergency_broadcast.sql` | `4224a2032722b9c4099abe70348734cff6f67860` |
| 044 advertising (v1) | PR #108 `044_virtual_advertising_emergency_broadcast.sql` | `360f8cd69f3f63b243aff6abd62452284accc32a` |

Important consequences:

- The city-assignment migration appears byte-for-byte identical in PR #108 slot 037 and PR #46 slot 043. This is a duplicate migration payload with two sequence numbers, not two distinct schema changes; the correct slot depends on the final dependency order.
- PR #91 and PR #119 both use slot 046 for different SQL payloads. This is a hard collision.
- The two advertising PR heads contain different SQL blobs and allocate different slots. They cannot be treated as interchangeable without reviewing the full diffs and choosing one authoritative implementation.
- Additional collisions in the table above were confirmed by distinct filenames on branch trees; their SQL content and dependency graphs still require full review before final numbering.

## Follow-up dependency and security review

The inspected PR #119 files indicate this agent-authorization chain:

- 040: append-only authorization decision audit table.
- 041: owner-scoped agent permission grants.
- 042: separate explicit owner consent records.
- 043: one-time Social-to-agent assertion replay records.
- 044: audit constraint extension to record consent decisions.
- 045: agent authorization rate-limit storage.
- 046: shared authorization concurrency leases.

PR #119's own documentation says these changes are stacked on PR #113. Therefore the chain cannot be considered independently merge-ready based only on PR #119's head; the parent branch and its migration/application changes must be included in the dependency review.

PR #91's migration 046 is the user-session registry, while PR #119's 046 is the agent concurrency lease table. PR #91's 047 and 048 then depend on its 046 session table and are session-specific. These cannot retain their current identifiers in a combined migration stream.

### Related Work Plan 19 controls still requiring implementation or verification

- Login throttling in PR #91 is keyed by normalized email/phone only. It lacks an independently verified network-source or global/edge rate limit. An identifier-only bucket can also be deliberately exhausted by an attacker to deny sign-in to a targeted account. Do not trust forwarded client-IP headers without an explicitly configured trusted proxy boundary.
- The PostgreSQL integration test directly exercises SQL statements; it is not an HTTP-level test of the actual Next.js login, session inventory, per-session revoke, logout, and authenticated route behavior.
- The bounded session-pruning helper exists, but no trusted scheduled worker invoking it has been verified. Do not expose cleanup through a public endpoint.

These findings are review requirements, not completed controls. No production migration or deployment is authorized by this registry.
