# Photorealistic Humanoid Milestone — Acceptance Checklist

This checklist is intentionally evidence-based. A checked item requires a committed implementation and a passing test or recorded device result.

## Discovery
- [ ] Inventory current Unity avatar appearance, humanoid animation, voice, gateway and Addressables implementations.
- [ ] Identify reusable code and gaps; avoid parallel/duplicate systems.
- [ ] Record Unity 6 package versions and Android render pipeline constraints.
- [ ] Compare candidate character pipelines for licence, rig, facial animation, Unity import and Android support.

## Character
- [ ] Approved full-body production human asset and provenance record.
- [ ] Facial rig, eye gaze, blink and emotion controls.
- [ ] Speech visemes and measured lip-sync alignment.
- [ ] Locomotion, idle, listening, turn-taking and gesture state machine.
- [ ] LODs, texture variants and versioned content bundle.
- [ ] No placeholder geometry/materials or loop-only conversation animation.

## Conversation and intelligence
- [ ] Streaming speech input/output adapters.
- [ ] Barge-in, interruption, cancellation and reconnect handling.
- [ ] Persona and policy boundaries.
- [ ] Explicit memory consent, retention and deletion behaviour.
- [ ] Permission-checked world/business tool calls.
- [ ] AI identity disclosure, mute/leave/report/block controls.

## Scale and delivery
- [ ] Ambient-to-active session promotion and demotion.
- [ ] Concurrency quotas, cost telemetry and provider failure fallback.
- [ ] Base APK launches without remote character/AI asset downloads.
- [ ] On-demand bundles support integrity checks, resume, cache and rollback.
- [ ] Server-side credentials only; no provider secrets in client bundles.

## Verification
- [ ] Unity Editor compile and automated tests.
- [ ] Runtime test with real character asset and live conversation.
- [ ] Android physical-device frame-time, memory, thermal and battery report.
- [ ] Poor-network/offline and download interruption tests.
- [ ] Multi-user session and load tests.
- [ ] Security, privacy, moderation and business-action tests.

## Not yet evidence
No item is considered complete solely because a source-contract test passes, a design document exists, an asset was downloaded, or a desktop render looks realistic.
