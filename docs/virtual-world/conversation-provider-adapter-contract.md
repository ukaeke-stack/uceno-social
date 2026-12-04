# UCENO Conversation Provider Adapter Contract

Status: Interface contract only. No provider SDK, credentials, live speech stream, or production adapter is connected.

## Boundary and ownership

The provider adapter translates provider conversation events into UCENO-owned session events and AvatarFaceFrame values. It must not call Unity APIs, mutate scene objects, or own avatar identity.

- **Provider adapter:** provider-specific authentication, event decoding, sequence validation, audio/viseme timestamp conversion, and cancellation.
- **Conversation session coordinator:** owns one active session per engaged avatar, turn state, cancellation, and session teardown.
- **Audio playback component:** owns scheduled audio playback and exposes the DSP-clock start point used for synchronization.
- **Facial scheduler:** accepts immutable frames plus a DSP target and utterance generation; applies due frames on Unity's main thread.
- **World identity/presence:** owns authenticated user/avatar identity. Provider session IDs are not UCENO user IDs.

Provider credentials must remain server-side or in an approved secure runtime secret store. Never embed API keys in the APK, Unity assets, logs, or this contract.

### Facial blendshape ownership

The facial driver writes absolute blendshape weights for its mapped viseme, expression, and listening channels. Those channels must therefore be dedicated to the facial driver: imported Animator clips and other runtime components must not animate or write the same blendshapes. Body animation may continue normally, and independent blink channels remain owned by the social-expression layer.

The driver rejects a mesh channel that resolves to more than one of its own categories (viseme, expression, or listening) and logs a warning. This protects against internal channel collisions; it does not detect Animator clip curves or third-party scripts. The asset-import acceptance test must inspect all relevant clips and runtime writers for overlapping blendshape ownership. If a character requires Animator-authored animation on the same facial channels, the integration must use a separately validated additive/overlay architecture rather than allowing both systems to write the same weights.

## Required normalized events

Every provider event must be normalized before reaching the avatar runtime. The normalized envelope carries:

- sessionId: opaque UCENO conversation-session identifier.
- utteranceId: unique identifier for one assistant speech utterance.
- sequence: monotonically increasing event sequence within the session.
- eventType: session_started, listening_started, user_speech_started, user_transcript_partial, user_transcript_final, assistant_turn_started, assistant_audio_started, assistant_audio_chunk, viseme_frame, expression_frame, assistant_audio_ended, turn_ended, interrupted, cancelled, session_ended, or provider_error.
- providerTime: optional provider clock value retained for diagnostics only; it is not directly passed to Unity.
- receivedMonotonicTime: local monotonic receive time for latency measurement, never wall-clock time.

Reject events for an unknown/closed session, an obsolete utterance, a duplicate or regressing sequence, or a mismatched session identity. Partial transcripts are ephemeral UI inputs unless a separately approved retention policy says otherwise.

## Audio and face synchronization

1. The audio component schedules a chunk and reports its actual Unity DSP playback start time.
2. The adapter maps provider-relative viseme offsets to that scheduled playback start: targetDspTime = audioChunkStartDspTime + visemeOffsetSeconds.
3. Submit each frame through AvatarTimestampedFaceFrameScheduler.SubmitFrameAtDspTime(frame, targetDspTime, generation).
4. Capture the scheduler's CurrentGeneration once when a new utterance begins. Every frame for that utterance must carry the captured token.
5. Do not substitute packet arrival time, UTC timestamps, device wall clock, or an uncalibrated provider clock for the DSP clock.
6. If a provider cannot provide speech-aligned viseme timing, mark the capability unavailable. Do not manufacture phoneme timestamps from transcript text and claim synchronized lip motion.

Audio and face events must share the same playback timeline. If audio is delayed, dropped, replaced, or rescheduled, the adapter must update or cancel corresponding face frames rather than allowing drift.

## Interruption, cancellation, and lifecycle

- **User barge-in:** immediately stop/cancel current assistant audio, call SubmitReset(), invalidate the current utterance, and transition the session to listening. Old-generation frames must be rejected.
- **Assistant cancellation:** stop queued audio, invalidate the utterance generation, reset facial state, and ignore late provider callbacks.
- **Audio end:** drain only frames whose scheduled audio was actually played, then reset to Silence/Neutral if no next utterance is active.
- **Provider disconnect/error:** cancel outstanding work, reset face and speaking/listening indicators, release audio resources, and expose a recoverable session error. Do not leave the avatar visibly speaking.
- **Session end/avatar despawn:** invalidate the session before disposing provider resources; all later callbacks must be ignored.
- **Reconnect:** create a new session identity or generation boundary. Never resume callbacks from a disposed session.

Reset and invalidation must be safe when called from a provider worker thread. Unity objects and blendshape APIs remain main-thread-only.

## Capability negotiation

The adapter reports explicit capabilities before an active conversation is accepted.

| Capability | Required evidence |
| --- | --- |
| Streaming input audio | Supported codec, sample rate, channel count, chunk format and maximum chunk size |
| Streaming output audio | Chunk sequencing, playback scheduling and cancellation semantics |
| Barge-in | Provider cancellation plus measured time to stop audible output |
| Speech recognition | Partial/final transcript semantics and language coverage |
| Speech synthesis | Voice availability, chunk boundaries and interruption behaviour |
| Viseme stream | Documented viseme vocabulary, per-frame timing and clock reference |
| Expressions | Documented expression values, confidence/weight semantics and timing |
| Session lifecycle | Start, timeout, reconnect, error and terminal events |
| Data governance | Retention, training use, regional processing, deletion and commercial terms |

A capability not documented and measured is reported as unsupported, not assumed.

## Required adapter interface behaviour

The implementation may use C# interfaces, events, or an existing service abstraction, but it must expose equivalent operations:

- Start a session with an authorized UCENO persona and explicit conversation policy.
- Send microphone audio chunks with sequence and format metadata.
- Receive normalized transcript, audio, viseme, expression, interruption, and error events.
- Cancel the active utterance without ending the entire session.
- End the session idempotently and release all provider resources.
- Report negotiated capabilities and health.
- Emit diagnostics without logging raw audio, secrets, or unnecessary transcript content.

The adapter must not directly execute business transactions or world actions. Those requests pass through the existing permission-checked world action bridge and require confirmation where applicable.

## Verification matrix before selecting a provider

The test harness must cover:

1. Duplicate, missing, delayed, and out-of-order provider events.
2. Partial transcript updates followed by one final transcript.
3. Audio chunks scheduled with the correct DSP start time.
4. Viseme offsets aligned to audio playback rather than packet arrival.
5. Barge-in while audio and future viseme frames are queued.
6. Late old-utterance callbacks rejected after reset.
7. New-generation frames accepted after interruption.
8. Provider timeout, disconnect, reconnect, and idempotent session disposal.
9. Invalid/non-finite timestamps, unknown visemes, invalid weights, and queue overflow.
10. No Unity API calls from worker threads.
11. No audio or facial activity after session end.
12. Measured first-audio latency, interruption latency, audio/viseme drift, and recovery time on the target Android device.

A fake deterministic provider only for automated contract tests is permitted. It is not a live integration and cannot satisfy the production AI gate.

## Provider selection gate

Do not choose or purchase a provider until a comparison records: Nigeria/regional availability, full-duplex latency, speech quality, interruption reliability, viseme/expression access, supported languages, concurrent-session limits, data handling, commercial rights, cost per active minute, rate limits, and fallback behaviour.

No provider has been selected by this document. No credentials, purchases, deployments, or production configuration are authorized.

## Acceptance

The adapter is considered integrated only after a real provider completes an end-to-end Unity session with scheduled audio and timestamped visemes, survives interruption/disconnect tests, and passes Android device profiling. A document, fake provider, source-string test, or green repository CI run alone is not integration acceptance.


## Unity session coordinator increment

`AvatarConversationSessionCoordinator` is now present as a provider-neutral Unity lifecycle boundary.

- Opens a local conversation session only after the trusted gateway has accepted the authenticated and consented request. Its public method is not an authorization mechanism.
- Accepts normalized provider events through a bounded, thread-safe queue. Provider callbacks do not touch Unity objects; state changes and facial component calls are applied from Unity's main thread.
- Rejects events for a different session, duplicate/regressing sequence numbers, invalid session/utterance identifiers, and events that do not match the current conversation state.
- Models connecting, listening, thinking, speaking, interrupted, faulted and closed states.
- Associates face frames with the active utterance and scheduler generation. Interruption, provider error, session end, disable and queue overflow invalidate queued facial work and reset the face.
- Queue overflow fails the session closed rather than silently dropping an arbitrary event.
- Does not capture microphone audio, synthesize/play audio, call a provider, retain transcripts, authorize agents, or execute world/business actions.

This is source implementation only. It has not yet passed Unity compilation, deterministic C# lifecycle tests, real provider integration, face-rig validation or Android device profiling. The next source gate is to add automated tests for every state transition, sequence/session rejection, queue overflow, worker-thread submission, interruption generation invalidation, and idempotent teardown before wiring any real provider.


## Deterministic coordinator test harness

A standalone .NET 8 test harness now compiles the production coordinator and facial scheduler source files against minimal Unity API test doubles. It exercises production state/event logic without requiring a Unity Editor license or pretending to validate rendering, audio devices, scene integration, or Android performance.

The current cases cover:
- legal session lifecycle and duplicate sequence rejection;
- foreign-session isolation and illegal state transitions;
- worker-thread event ingress with main-thread state application;
- bounded queue overflow and fail-closed behaviour;
- interruption invalidating a prior facial generation;
- rejection of face frames from an obsolete utterance or generation;
- idempotent session teardown.

Run locally from the repository root:

`dotnet run --project unity/UCENOVirtualWorld/Tests/AvatarConversationCoordinator/AvatarConversationCoordinator.Tests.csproj --configuration Release`

The harness is deliberately not a replacement for Unity Test Framework tests or a Unity Editor compile. It verifies the coordinator's deterministic control logic against the actual checked-in production C# files, while Unity API behaviour is represented by minimal test doubles. Runtime scene, facial blendshape, audio scheduling and platform acceptance remain separate gates.


### Test implementation and indicator-reset correction — 2026-12-04

The standalone deterministic harness now runs ten cases against the production coordinator and scheduler C# source: lifecycle/duplicate sequence, session isolation/invalid transitions, malformed envelopes, worker-thread ingress, queue overflow, interruption generation invalidation, active-utterance and generation validation for face frames, listening/speaking indicator resets, provider-error fail-closed behaviour, and idempotent teardown.

The test work exposed and corrected two implementation details:
- Repeated `CloseSession()` previously repeated facial generation resets. It now exits without duplicate reset side effects after closure, and does not attempt to re-close an already faulted session with no active identity.
- Facial reset now clears both speaking and listening indicators immediately before scheduling the facial neutral reset, preventing stale visible activity after speech end, interruption, provider failure, or teardown.

GitHub Actions run [47414872891](https://github.com/ukaeke-stack/uceno-social/actions/runs/47414872891) completed successfully on commit `231ed9101c4d41317f418782941c76d5b61183fe`. The source contract passed and the deterministic harness reported **10 tests passed**. This is deterministic control-logic verification with Unity API test doubles, not Unity Editor compilation or a device/visual acceptance result.


### Barge-in state transition verification — 2026-12-04

A further test covered providers that emit `ListeningStarted` directly while the avatar is speaking, rather than a separate `Interrupted` event first. This path now invalidates the old facial generation, clears the speaking indicator, restores listening state, and rejects late frames from the cancelled utterance.

The expanded deterministic harness passed **11 tests** in GitHub Actions run [47415382405](https://github.com/ukaeke-stack/uceno-social/actions/runs/47415382405), commit `a5636cbcecd186b9a9772dfed43a8dfa86839e95`. Unity Editor compilation and real audio/face-rig/device acceptance remain outstanding.
