# UCENO Realtime Audio Transport Contract

Status: implementation specification. This document defines the transport boundary for the next Work Plan 8 increment. It does not claim that microphone capture, network streaming, speech generation, or a live provider is implemented.

## Scope

Connect the existing conversation lifecycle coordinator and DSP-timed facial scheduler to a future provider-neutral audio transport. The transport owns audio packetization and playback scheduling; it does not own UCENO identity, permissions, consent, avatar state, or world actions.

The existing `AvatarConversationSessionCoordinator` remains the sole owner of conversation lifecycle state. The existing `AvatarTimestampedFaceFrameScheduler` remains the sole owner of timestamped facial-frame application.

## Canonical stream envelope

Every audio packet is associated with one authenticated UCENO conversation session and one direction:

| Field | Requirement |
| --- | --- |
| sessionId | Opaque, server-issued conversation session ID; never a user ID |
| streamId | Unique ID for one input or output audio stream |
| utteranceId | Required for assistant output; optional for continuous user input |
| sequence | Unsigned, strictly increasing per stream; gaps are detectable |
| direction | `input` or `output` |
| codec | Explicit negotiated codec; never inferred from payload |
| sampleRateHz | Explicit negotiated sample rate |
| channels | Explicit channel count |
| sampleFormat | Explicit PCM/encoded format |
| durationMs | Derived from decoded sample count, checked against payload length |
| payload | Bounded binary audio bytes; excluded from logs and diagnostic events |
| providerTimestamp | Optional diagnostic value only; never used as Unity DSP time |

A packet is invalid if required identifiers are absent, lengths exceed negotiated limits, sequence is duplicated/regressing, codec/format differs from the negotiated stream, or its session is closed. A missing sequence is recorded as packet loss; it must not be silently renumbered.

## Input audio path

1. Start capture only after the server confirms authenticated identity, active consent, and the applicable conversation permission.
2. Negotiate codec, sample rate, channel count, packet duration, maximum payload size, and supported languages before opening the microphone.
3. Capture on the platform audio thread using bounded preallocated buffers. Do not allocate per audio callback.
4. Copy or transfer packet ownership into a bounded transport queue; never hold Unity audio callback locks while performing network I/O.
5. Apply backpressure explicitly. If the queue reaches its high-water mark, drop only according to a documented policy and emit a sequence-gap diagnostic. If sustained overload prevents intelligible speech, terminate or pause the stream rather than accumulating latency.
6. Stop capture immediately on permission revocation, user mute, session end, avatar despawn, or app audio-focus loss.

Raw microphone audio is transient by default. Persisting it requires a separate, explicit retention decision and user-facing disclosure.

## Output audio path and DSP synchronization

1. Validate session, stream, utterance, sequence, codec, and payload bounds before decoding.
2. Decode into bounded buffers and schedule playback through one audio playback owner.
3. The playback owner returns the actual scheduled Unity DSP start time for each accepted chunk.
4. Convert provider-relative viseme offsets to that playback timeline: `targetDspTime = scheduledChunkStartDspTime + visemeOffsetSeconds`.
5. Submit the associated facial data using the utterance's captured scheduler generation. Prefer the scheduler's atomic batch/timeline APIs for one speech chunk; do not partially commit a chunk's face data.
6. If a chunk is rejected, dropped, rescheduled, or cancelled, cancel or invalidate its corresponding facial data. Audio and face events must never use separate clocks.
7. On audio completion, drain only facial frames corresponding to audio that actually played, then reset to neutral unless a subsequent utterance is active.

Packet arrival time, UTC time, provider wall-clock time, and transcript character position are not substitutes for DSP playback time.

## Cancellation and barge-in

Barge-in is a high-priority control path, not an ordinary queued audio packet.

- Cancel the active output utterance and flush queued output audio.
- Invalidate the active facial generation before accepting new utterance frames.
- Clear speaking state and restore listening state through the conversation coordinator.
- Reject every late packet and viseme callback carrying the cancelled utterance ID or old generation.
- Do not wait for a provider acknowledgement before stopping locally queued audio.
- A provider acknowledgement is useful for diagnostics but cannot be required for local interruption.

Session cancellation must be idempotent. A reconnect creates a new stream identity and generation boundary; it never resumes a disposed stream.

## Buffer and latency policy

All buffers must have explicit maximum packet count, maximum byte count, and maximum media duration. A byte-only limit is insufficient because packet duration can vary.

Measure at minimum:
- capture-to-server ingress latency;
- server-to-client first-audio latency;
- output jitter-buffer depth;
- packet loss and late-packet rate;
- audio/viseme alignment error;
- local barge-in-to-silence latency;
- reconnect and resource-release time.

Do not hide overload by growing queues. Prefer a bounded latency budget and a recoverable stream error over unbounded delay.

## Threading and lifecycle

- Platform audio callbacks: capture/copy only; no Unity scene or component calls.
- Network/provider callbacks: validate and enqueue immutable events only.
- Unity main thread: lifecycle transitions, scene/component access, facial driver state.
- Audio playback thread: decode/schedule according to the platform audio API; no scene mutation.
- Session teardown: invalidate IDs/generations first, then stop capture/playback, cancel network work, drain/dispose buffers, and release native audio resources.

Every callback must tolerate cancellation racing with delivery. No callback may revive a closed session.

## Security and privacy requirements

- Provider credentials remain server-side; the Android APK contains no provider secret.
- The server binds each stream to an authenticated UCENO account, avatar, session, and current consent grant.
- Clients cannot choose another user's session ID or impersonate a provider callback.
- Enforce per-account and per-session rate, duration, concurrency, and byte quotas server-side.
- Never log raw audio, access tokens, full transcript payloads, or unnecessary personal content.
- Provider retention, training use, processing region, deletion, and commercial terms must be reviewed before provider selection.
- AI speech must not independently authorize purchases, transfers, moderation actions, or other consequential world actions.

## Deterministic acceptance tests

The fake transport harness must test:

1. Correct packet metadata and payload-length validation for each negotiated codec/format.
2. Duplicate, regressing, missing, and out-of-order sequence handling.
3. Stream/session/utterance isolation, including reconnect with a new stream ID.
4. Input queue saturation and bounded-memory behaviour under sustained overload.
5. Output jitter, late packets, packet loss, and playback rescheduling.
6. DSP start-time propagation and exact viseme-to-audio timeline mapping.
7. Atomic facial batch rejection when any frame is stale or exceeds capacity.
8. Barge-in while audio and future viseme data are queued.
9. Late audio and facial callbacks after cancellation, session close, avatar despawn, and consent revocation.
10. Audio-focus loss, microphone permission revocation, provider timeout, and reconnect.
11. Idempotent teardown with no callbacks after resource disposal.
12. No Unity API access from network or platform audio worker threads.

The tests must assert bounded queue sizes and prove that overload does not create unbounded latency or memory growth.

## Exit gates

This transport specification is not implementation acceptance. Before a real provider is enabled, all of the following are required:

- deterministic fake-transport tests pass against production transport code;
- server-side identity, permission, consent, quota, and audit gates are verified;
- provider data-governance and regional availability review is complete;
- Unity Editor compilation and imported character/audio scene validation pass;
- target Android device tests measure latency, audio focus, memory, thermals, and interruption;
- a real end-to-end session demonstrates audio/viseme synchronization and clean teardown.

Until then, keep the feature provider-neutral, disabled by default, and the PR in draft.
