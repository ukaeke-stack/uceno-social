# UCENO Production Recovery Runbook

**Status:** Operational procedure draft; provider settings and recovery objectives must be verified before this is treated as an approved production runbook.

## Scope and recovery boundaries

UCENO depends on separate systems. A database restore does not restore uploaded media, deployment configuration, signing keys, push credentials, or Unity content.

| System | Recovery source | Important boundary |
|---|---|---|
| Neon PostgreSQL | Neon-managed backups / point-in-time restore, subject to the active plan and configured retention | Restore to a separate branch first; never overwrite production as an initial test |
| Render web service | Last known-good deployment and deployment history | Roll back application code only after checking database compatibility |
| Cloudinary media | Cloudinary account, asset library and provider recovery/export options | Database rows and media binaries are separate; verify both |
| GitHub repository | Protected main branch, reviewed commits and releases | Source control is not a backup of production database or secrets |
| Android signing | Offline encrypted keystore backup and restricted GitHub Actions secrets | Losing the original signing key can prevent in-place APK updates |
| Firebase / LiveKit | Provider configuration and secured service credentials | Rotate exposed credentials; never place secret values in incident tickets or logs |
| Unity Addressables | Versioned remote content and its published manifests | Preserve the last known-good content version; do not delete cached or published content during an incident |

## Incident declaration and containment

1. Record the incident start time in UTC, affected services, symptoms, reporter and incident lead.
2. Classify the incident: availability, data integrity, suspected compromise, media loss, release regression, or provider outage.
3. Preserve relevant logs, deployment IDs, commit SHAs and provider event IDs before they expire.
4. For suspected compromise, restrict affected credentials and sessions, rotate secrets through their provider consoles, and preserve evidence. Do not paste secrets into GitHub issues or chat.
5. Stop risky deployments and schema changes while the incident is being assessed.
6. Communicate user impact without publishing personal data or exploitable technical details.

## Neon PostgreSQL recovery procedure

The exact menu labels and retention depend on the active Neon plan and project configuration. Verify them in the Neon console at the time of recovery.

1. Open the UCENO production Neon project and confirm the project/branch identity. Do not select Family Roots, Omegaplus, or another unrelated database.
2. Inspect the available restore points and confirm the desired recovery timestamp is within the provider's retained history.
3. Create a new recovery branch from the selected point. Do not reset or replace the production branch during initial recovery.
4. Connect only through a secured environment variable or provider-managed connection. Never print the connection string.
5. Run read-only integrity checks: expected tables and migration state, key row counts, foreign-key consistency, and representative user/post/message records using approved access controls.
6. Deploy the candidate application against the recovery branch in an isolated environment. Run the production build and smoke suite, then targeted authentication, authorization, messaging, media-reference and notification checks.
7. Compare data loss against the incident's last known-good timestamp. Record the actual recovery point and any missing writes.
8. Obtain explicit production-change authorization before any branch promotion, connection-string switch or data restoration affecting production.
9. After an authorized cutover, monitor errors, database connections, latency and user-facing flows. Keep the original branch intact until recovery is accepted and the rollback window has passed.

**Never** test restore by deleting production data, running destructive SQL against the production branch, or exposing database credentials.

## Application rollback

1. Identify the last known-good Render deployment and its commit SHA.
2. Check whether any migrations or data-format changes occurred after that deployment.
3. If the new schema is backward compatible, roll back the service using Render's deployment controls.
4. If schema compatibility is uncertain, do not blindly roll back application code. Prepare a forward fix or a separately reviewed database recovery plan.
5. Verify login, feed reads, posting, messaging, media access and push-triggering flows after rollback.

## Media and credential recovery

- Confirm Cloudinary assets still exist independently of database metadata. Do not assume restoring PostgreSQL restores uploaded files.
- Verify the Firebase server credential and Android Firebase configuration are available in their authorized secret stores.
- Verify the original Android release keystore and alias from the offline encrypted backup before any release recovery.
- Rotate credentials only through provider consoles and update the relevant deployment secrets. Schedule a controlled redeploy and verify service connectivity.
- Restore Unity Addressables from a known-good published version; validate manifests, hashes and client compatibility before changing the active content pointer.

## Recovery verification checklist

- [ ] Incident timeline and affected services recorded.
- [ ] Correct UCENO production Neon project and branch confirmed.
- [ ] Restore point and provider retention verified.
- [ ] Recovery branch created without modifying production.
- [ ] Schema/migration inventory and representative data checks passed.
- [ ] Isolated application build and smoke tests passed.
- [ ] Media assets and references checked separately.
- [ ] Required provider credentials verified without exposing values.
- [ ] Production cutover explicitly authorized and documented.
- [ ] Post-recovery monitoring and user-flow checks passed.
- [ ] Incident report records data-loss window, recovery duration, root cause and follow-up actions.

## Recovery objectives and rehearsal

Do not claim an RPO or RTO until the business owner approves targets and a timed restore rehearsal demonstrates them.

Record the following during each rehearsal:

- **Observed RPO:** time between the last recoverable database state and the simulated incident.
- **Observed RTO:** elapsed time from incident declaration to verified service recovery.
- **Restore point:** provider timestamp and branch identifier.
- **Validation evidence:** test run URL, deployment ID, commit SHA and integrity-check results.
- **Limitations:** media, credentials, notifications, calls and remote Unity content verified separately.

A successful backup indicator is not proof of a recoverable application. Run a restore rehearsal on an isolated branch before launch and repeat it on a defined schedule.

## UCENO Neon project inspection — 2026-12-07

A read-only provider inspection of the project named `uceno` returned the following operational warnings:

- Project ID: `empty-river-03798156`.
- Reported point-in-time history retention: `21600` seconds (6 hours).
- The default/primary branch named `production` (`br-holy-cloud-b4klj78e`) was reported as **archived**.
- The project owner metadata reported the `free_v3` subscription tier.
- Several prior validation/development branches were also archived.

These are provider-reported settings at inspection time, not proof of backup restore success. The six-hour history window is a narrow recovery window and may be insufficient for a production social platform. The archived default branch is a launch blocker until the owner confirms the intended active production database and safely restores/activates the correct branch through Neon. Do not create a new empty production database or switch Render's `DATABASE_URL` based only on this finding.

Before any database change:
1. Confirm in the Neon console that this is the intended UCENO project and inspect its current branch state.
2. Confirm whether the archived `production` branch is the intended data source and whether a recoverable state exists.
3. Confirm whether Render still points to this project's branch; inspect the variable name/status only, never reveal its value.
4. Decide on a retention target and plan only after checking cost and availability. Do not assume a higher retention tier is enabled.
5. Restore/activate a candidate branch only with explicit production-change authorization, then verify its data before any application connection switch.
