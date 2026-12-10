# UCENO Realtime Audio Output Pump

Status: source implementation with deterministic fake-sink tests. No production decoder, audio device integration, provider, or Unity scene wiring is included.

## Purpose

The output pump connects validated output packets to a platform-owned playback boundary. It is intentionally provider-neutral and does not assume a codec implementation.

## Ownership

- `AvatarRealtimeAudioPacketBuffer`: immutable packet validation, per-stream sequence checks, bounded packet/byte/media-duration queue.
- `AvatarRealtimeAudioOutputPump`: one active output session/stream/utterance, output-only packet admission, bounded per-tick scheduling, cancellation and fail-closed behaviour.
- `IAvatarAudioPlaybackSink`: platform implementation responsible for decoding and scheduling actual audio. It must return the real DSP playback start time.
- `ChunkScheduled`: emits the accepted packet and actual DSP start. A Unity-side adapter can use this event to submit the corresponding provider viseme cues through `AvatarSpeechDspTimeline.SubmitVisemeChunk`.

## Safety and ordering

1. The caller begins an utterance only after the authenticated gateway and conversation coordinator accept it.
2. Packets must match the active session, stream, utterance and output direction.
3. Packet sequence ordering and queue capacity are enforced by the bounded packet buffer.
4. `Pump(maxPackets)` schedules no more than the caller's per-tick budget.
5. No DSP time is inferred from packet arrival or provider timestamps. The sink's actual scheduled DSP start is the only emitted clock.
6. A rejected chunk, thrown scheduling call, or non-finite/negative DSP start faults the output and cancels the utterance.
7. Cancellation flushes the stream queue before asking the sink to cancel playback. Late packets cannot reopen the cancelled utterance.
8. The pump contains no Unity API calls and is safe to exercise with a deterministic fake sink.

## Deterministic tests

The standalone .NET 8 harness now includes:
- session and stream identity isolation;
- byte, packet and media-duration bounds;
- concurrent producer contention and accounting;
- output-direction/session/utterance admission checks;
- per-pump scheduling budget and propagation of the sink's DSP timestamps;
- fail-closed handling of invalid DSP timestamps;
- idempotent cancellation, queue flush and late-packet rejection.

Run from the repository root:

`dotnet run --project unity/UCENOVirtualWorld/Tests/RealtimeAudioPacketBuffer/RealtimeAudioPacketBuffer.Tests.csproj --configuration Release`

## Not yet implemented

- microphone capture or input transport;
- PCM/Opus decoder;
- Unity `AudioSource.PlayScheduled` sink;
- Android audio-focus and route handling;
- viseme cue transport/wiring from a real provider;
- network jitter buffer, retransmission or congestion policy;
- server-side stream authorization, consent, quotas and provider adapter;
- Unity Editor compilation, real character/audio scene test and Android profiling.

A passing fake-sink test validates control logic only. It does not establish audible playback, synchronized facial animation, production streaming, or release readiness.


## PCM decoding boundary

AvatarPcmAudioDecoder now provides the first concrete codec boundary for the output path:

- Decodes little-endian signed PCM16 into normalized interleaved float samples.
- Decodes little-endian PCM float32, rejects NaN/infinity, and clamps finite overshoot to [-1, 1].
- Checks direction, codec/sample-format agreement, packet dimensions and a configurable decoded-sample ceiling before allocating the output array.
- Rejects Opus explicitly. Opus packets remain transportable, but require a separately implemented and validated Opus decoder; encoded bytes are never treated as PCM.
- Returns no partial sample array on failure.

The decoder is platform-neutral and has deterministic harness coverage for signed boundaries, byte order, normalization, float clipping, non-finite rejection, direction, unsupported codecs and allocation limits. It is not a Unity playback sink: no AudioClip, AudioSource, PlayScheduled, resampling, device routing, codec negotiation or audible playback is implemented by this change. The next integration must consume decoded samples in a Unity-owned sink, schedule the clip on AudioSettings.dspTime, and pass that exact start timestamp to AvatarSpeechDspTimeline; tests must verify sample/channel alignment, underruns, cancellation of already scheduled audio, and face/audio drift.


## Unity PCM playback sink

AvatarUnityPcmPlaybackSink is the Unity-side implementation of IAvatarAudioPlaybackSink. It decodes each output packet through AvatarPcmAudioDecoder, creates a short-lived AudioClip and dedicated AudioSource, and schedules that source with AudioSource.PlayScheduled using AudioSettings.dspTime plus a configurable lead. It returns the exact scheduled start timestamp to the output pump; consecutive chunks are placed on a contiguous DSP timeline. Dedicated sources prevent assigning a later clip from replacing an already scheduled clip. Cancellation and session stop call AudioSource.Stop for every matching queued chunk, then release its clip and GameObject. Completed chunks are reclaimed from Update after their DSP end time.

This component must be called on Unity's main thread. Provider/network threads must not call Unity APIs; they should hand packets to a main-thread queue before invoking the pump. It currently supports PCM16 and PCM float32 only, does not resample, does not implement Opus, and does not yet bind provider phoneme cues to the face scheduler automatically. The sink has not been compiled in Unity or exercised on an Android device in this environment. The next integration must add a single-owner main-thread pump driver, verify cancellation and audio focus on target devices, and submit matching viseme cues against each returned DSP start without replacing still-active future face timelines.


## Unity playback integration added

The branch now includes `AvatarRealtimeAudioUnitySink` and `AvatarRealtimeAudioOutputDriver`:

- The sink decodes PCM16/PCM float32 packets, creates short-lived Unity `AudioClip` instances, and schedules each chunk with `AudioSource.PlayScheduled`.
- The exact DSP timestamp passed to `PlayScheduled` is returned to the output pump. Chunks for the same utterance are scheduled contiguously, with a small configurable lead time when the queue is empty.
- Scheduled clips are retained until their scheduled DSP end plus a cleanup margin. This is measured against `AudioSettings.dspTime`, not enqueue wall-clock time, so delayed queue drains do not destroy clips before playback.
- Utterance cancellation and session shutdown stop and release scheduled sources, including chunks that have not started yet.
- The driver accepts immutable provider packets through a bounded `ConcurrentQueue`; provider callbacks can submit from worker threads, while Unity audio APIs and pump scheduling run from `Update` on the main thread. It rejects stale-generation ingress after cancellation/restart.
- The driver's `ChunkScheduled` event exposes the packet and exact DSP start. A caller with provider phoneme/viseme cues must use that event to call `AvatarSpeechDspTimeline.SubmitVisemeChunk` with the matching cue data and face generation.

Limitations remain: the Unity sink supports PCM16 and PCM float32 only, mono/stereo, and the packet transport's sample-rate limits. It does not decode Opus, resample, capture microphone input, connect to a live AI provider, implement echo cancellation/noise suppression, or demonstrate audible output on a device. The source has not been compiled in Unity Editor or tested on Android. The .NET harness cannot compile UnityEngine-dependent files, so CI path filters trigger the existing source-contract workflow but do not prove Unity runtime behavior. A Unity build/device validation gate is still required.


## Audio-to-viseme synchronization bridge

`AvatarRealtimeSpeechPlaybackBridge` now provides an atomic provider-facing entry point for aligned output:

1. The provider submits one output packet together with its matching ordered `AvatarSpeechVisemeCue` list, transition duration and face generation.
2. The bridge validates and copies the cue list into a bounded pending map keyed by session, stream, utterance and packet sequence.
3. Only after the cue payload is registered does it submit the audio packet to the thread-safe output driver.
4. When Unity schedules the packet, the output driver emits the exact `AudioSettings.dspTime` value passed to `AudioSource.PlayScheduled`.
5. The bridge consumes the matching cue list and calls `AvatarSpeechDspTimeline.SubmitVisemeChunk` using that exact DSP start and the packet's media duration. A missing or rejected cue payload cancels the utterance rather than allowing a silently desynchronized face timeline.

The bridge rejects duplicate/missing aligned payloads, invalid cue ordering/weights/viseme identifiers, cue offsets outside the audio chunk, and pending-map overflow. Cancellation clears pending cues and resets the face scheduler. The provider must supply genuinely time-aligned phoneme/viseme cues; this code does not infer lip shapes from raw audio or synthesize phoneme timings. Provider integration and Unity/Android runtime validation are still outstanding.
