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
