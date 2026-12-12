# UCENO Production Monitoring and Alerting Plan

**Status:** Configuration specification; provider-side monitors and alert delivery are not yet configured or verified.

## Monitoring scope

Monitor the public web service, database readiness, core user journeys, and external dependencies independently. A successful HTTP response from the home page does not prove that PostgreSQL, media uploads, calls, push delivery, or Unity content delivery are healthy.

| Signal | Probe / source | Failure condition | Response |
|---|---|---|---|
| Web availability | External HTTPS check of `/` | Non-2xx or connection failure for 2 consecutive checks | Check Render service health, latest deployment and application logs |
| Database readiness | External HTTPS check of `/api/health` | HTTP 503 or invalid health JSON for 2 consecutive checks | Check Neon project/branch status, connectivity and connection limits; do not switch branches automatically |
| Authentication | Synthetic unauthenticated request to `/api/auth/me` | Unexpected non-200 response | Inspect session secret/configuration and application logs; never log session cookies |
| API authorization | Anonymous POST to protected media/call endpoints | Anything other than expected 401 | Treat as a security regression; preserve logs and investigate before release |
| Database capacity | Neon metrics | Provider connection saturation, storage threshold or sustained resource pressure | Investigate queries/connections and provider capacity; alert before exhaustion |
| Application errors | Render logs / available error telemetry | Sustained 5xx increase or repeated critical exceptions | Correlate with deployment SHA and dependency status |
| Media delivery | Authenticated synthetic upload/read test using a dedicated test account and disposable test asset | Upload or retrieval failure | Check Cloudinary status, credentials and asset references; clean up only the dedicated test asset |
| Call signaling | Authenticated controlled test account pair | Token or signaling failure | Check LiveKit service, token issuance and network connectivity |
| Push delivery | Dedicated test device/account | Expected test notification not received within approved window | Check Firebase credentials, token registration and provider delivery status |
| Addressables | Versioned manifest/hash check and controlled client download | Missing manifest, hash mismatch or failed download | Keep last known-good content version; do not delete published content |

## Initial alert policy (proposed; owner approval required)

These are starting thresholds for review, not measured UCENO service-level objectives.

- **Critical:** database readiness returns 503 for 2 consecutive 1-minute checks; web availability fails for 2 consecutive 1-minute checks; confirmed unauthorized access or suspected credential compromise.
- **High:** application 5xx rate exceeds 5% over a 5-minute window with at least 20 requests; provider resource utilization exceeds 85% for 10 minutes; media/call/push synthetic checks fail twice consecutively.
- **Warning:** resource utilization exceeds 70% for 15 minutes; elevated latency persists for 10 minutes; backup retention or branch state differs from the approved recovery policy.
- **Recovery:** require 3 consecutive successful checks and an operator review before closing an availability incident. Do not automatically promote a database branch or roll back a deployment based only on a probe.

Tune thresholds after collecting baseline traffic and provider metrics. Low-volume services need synthetic checks rather than percentage-only alert rules.

## Alert delivery and ownership

Before production approval, configure at least two independently reachable notification routes for critical incidents (for example, an on-call email plus an approved mobile notification channel). Test each route with a harmless test alert and record delivery time, recipient acknowledgement and escalation owner.

Do not put secrets, personal data, session tokens, full database URLs, or raw user content in alert payloads. Include service name, environment, UTC timestamp, deployment SHA, probe name, status code and a link to access-controlled logs.

## Operational safeguards

1. Keep probes read-only and use dedicated synthetic accounts for authenticated checks.
2. Rate-limit external probes and avoid expensive database queries.
3. Health endpoints must return coarse status only; detailed diagnostics belong in access-controlled provider logs.
4. Do not expose internal dependency names or exception text publicly.
5. No automated database branch promotion, destructive recovery, credential rotation, payment activation or production rollback.
6. Review alert thresholds monthly and after material architecture or traffic changes.

## Acceptance evidence required

- [ ] Render and Neon service/branch identities confirmed for UCENO.
- [ ] Web and database external probes configured at the approved interval.
- [ ] Critical/high/warning thresholds approved by the service owner.
- [ ] Two notification routes configured and test-delivery evidence recorded.
- [ ] On-call owner and escalation procedure documented.
- [ ] Synthetic authentication, media, calls and push checks use dedicated test identities.
- [ ] Alert noise, false positives and recovery closure behavior reviewed.
- [ ] Monitoring links and incident procedure added to the production operations runbook.

**Release gate:** this document alone does not mean monitoring is active. Mark monitoring operational only after provider configuration and alert-delivery tests are evidenced.
