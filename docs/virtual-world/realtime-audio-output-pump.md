# UCENO Realtime Audio Output and Speech Synchronization

Status: source implementation with deterministic platform-neutral tests. Unity playback code is present but has not been compiled in Unity Editor or validated on Android hardware. No live speech provider is connected.

## Pipeline ownership

- `AvatarRealtimeAudioPacketBuffer`: validates immutable audio packets and bounds packet count, bytes, media duration and per-stream sequence progression.
- `AvatarRealtimeAudioOutputPump`: accepts output packets for one active session/stream/utterance, schedules a bounded number per update, and fails closed on sink errors or invalid DSP timestamps.
- `AvatarPcmAudioDecoder`: decodes little-endian PCM16 and PCM float32 into normalized interleaved samples. It rejects malformed data, non-finite float samples, unsupported formats and excessive decoded sample counts. Opus is not decoded.
- `AvatarRealtimeAudioUnitySink`: Unity-main-thread PCM playback implementation. It creates one short-lived AudioClip/AudioSource per packet, schedules with `AudioSource.PlayScheduled` using `AudioSettings.dspTime`, and returns the exact scheduled start timestamp. Scheduled objects are retained until their DSP playback window ends; cancellation stops queued chunks.
- `AvatarRealtimeAudioOutputDriver`: bounded thread-safe provider ingress. Worker callbacks enqueue immutable packets; Unity audio operations and pump scheduling occur in `Update`. Generation checks reject stale packets after cancellation/restart.
- `AvatarRealtimeSpeechPlaybackBridge`: accepts each output packet with its matching ordered viseme cues, stores the cues before audio ingress, and submits them against the exact DSP start emitted by the sink. Missing or invalid cue alignment cancels the utterance.

## Continuous speech timeline behavior

A multi-packet utterance must not replace the still-pending facial timeline each time a new audio packet is scheduled. `AvatarTimestampedFaceFrameScheduler.SubmitVisemeTimeline` therefore appends a later chunk to an active timeline when:

- the face-generation token matches;
- all new keyframes are strictly later than the last accepted keyframe and the latest observed/applied DSP time;
- the transition duration matches the active utterance timeline;
- the combined keyframe count stays within the configured maximum; and
- the new audio end time extends the existing timeline.

Overlapping, out-of-order, stale-generation or over-capacity chunks are rejected atomically. This preserves previously scheduled mouth shapes while extending the same utterance. The bridge cancels audio if the scheduler rejects a chunk, rather than allowing silent audio/face drift.

## Threading and failure boundaries

1. The caller begins an utterance only after the authenticated gateway and conversation coordinator accept it.
2. Provider/network threads may submit immutable packet/cue data, but must not call Unity APIs.
3. The Unity driver drains ingress and schedules output from the main thread.
4. The sink's actual `PlayScheduled` DSP start is the only clock used to place corresponding viseme keyframes.
5. Cancellation flushes pending ingress, clears pending cues, stops scheduled audio and advances/reset face generation.
6. Sink errors, cue mismatch, invalid DSP time, queue overflow or timeline rejection fail closed. The pump emits a playback-failure notification after stopping the sink; the driver forwards it on the Unity main thread and the speech bridge clears pending cues and resets the face scheduler. This prevents a previously queued mouth timeline from continuing after audio has faulted.

The conversation coordinator and playback bridge are not authentication or authorization systems. Server-side identity, permission, consent, audit, quotas and provider policy remain prerequisites before a real provider or world/business actions are connected.

## Deterministic verification

The standalone .NET 8 harness exercises packet validation/bounds, concurrency, decoder behavior, output pump scheduling/cancellation, conversation lifecycle, face-generation invalidation, DSP ordering, coarticulation, and continuous viseme chunk append/rejection.

Run from the repository root:

`dotnet run --project unity/UCENOVirtualWorld/Tests/RealtimeAudioPacketBuffer/RealtimeAudioPacketBuffer.Tests.csproj --configuration Release`

`dotnet run --project unity/UCENOVirtualWorld/Tests/AvatarConversationCoordinator/AvatarConversationCoordinator.Tests.csproj --configuration Release`

These tests use fake sinks and Unity API test doubles. They do not compile the UnityEngine-dependent sink/driver/bridge, establish audible output, verify Android audio focus or route changes, or prove face/audio synchronization on a real rig.

## Remaining acceptance gates

- Unity 6 Editor compilation of all changed scripts.
- Android device playback tests: chunk continuity, supported sample rates/channels, interruptions, cancellation of future scheduled chunks, app background/foreground, audio focus and output-route changes.
- Measure end-to-end latency, underruns and audio/face drift under network jitter and device load.
- Connect a real provider only after comparing Nigeria availability, language coverage, latency, viseme/phoneme event quality, data terms, retention, security and cost.
- Implement and validate Opus only if required by the selected provider; add resampling if provider/device rates differ.
- Add microphone capture, echo cancellation and noise suppression only as part of a separately tested full-duplex input pipeline.
- Verify provider-generated viseme timing against actual speech. Raw audio-to-viseme inference is not implemented by this bridge.
- Import and visually validate the production humanoid face rig and authored blendshape mappings. No placeholder avatar is accepted as final quality evidence.

No APK, production provider credentials, deployment, Addressables publication or release readiness is claimed by this source increment.
