# UCENO Avatar Facial Animation Input Contract

Status: Runtime input component added; provider integration and real-face validation pending.

## Purpose

`AvatarFacialAnimationDriver` is the Unity-side, provider-neutral sink for facial animation. It is deliberately separate from speech recognition, speech synthesis, dialogue orchestration and the network transport.

A provider adapter must translate its own streamed output into `AvatarFaceFrame` values. No Nuance Labs, MetaHuman or other vendor SDK is required by this component.

## Runtime API

- `ApplyFrame(AvatarFaceFrame frame)`: apply one complete frame from a conversation adapter.
- `SetViseme(AvatarViseme viseme, float weight)`: set the active speech mouth shape.
- `SetExpression(AvatarFaceExpression expression, float weight)`: set the active expression.
- `SetListening(bool)`: expose the listening state and drive an authored attention brow channel when present.
- `SetSpeaking(bool)`: expose the current speech state; actual mouth motion must be supplied by viseme frames.
- `ResetFrame()`: clear viseme, expression, listening and speaking state after interruption, cancellation or disconnect.

Viseme values: Silence, PP, FF, TH, DD, KK, CH, SS, NN, RR, AA, E, I, O and U.

Expression values: Neutral, Smile, Frown, Surprise, Concern, Anger and Sadness.

Weights are normalized to 0–1 and blended toward authored blendshape weights. The component does not generate geometry, synthesize speech, infer emotions from a camera, or invent missing blendshapes.

## Asynchronous provider handoff

`AvatarFaceFrameMailbox` is the boundary for provider callbacks that may arrive on audio/network worker threads. Add it beside the facial driver. Provider callbacks call `SubmitFrame(frame)` or `SubmitReset()`; the mailbox transfers the newest pending state to the driver during Unity's main-thread `LateUpdate`, before the driver's blendshape update.

The mailbox is latest-frame-wins and intentionally coalesces intermediate frames. This prevents unbounded queues and avoids touching Unity objects from worker threads, but it is not a phoneme timeline. Providers that need exact audio/viseme synchronization must retain timestamps and schedule frames against the audio playback clock rather than assuming one callback equals one rendered frame. A reset supersedes pending frames so an interrupted or disconnected session cannot replay stale mouth motion.

## Timestamped speech synchronization

`AvatarTimestampedFaceFrameScheduler` provides an input path for speech providers that can timestamp visemes against the audio playback clock. Capture `CurrentGeneration` once when an utterance starts, then call `SubmitFrameAtDspTime(frame, targetDspTime, generation)` with that token and a timestamp expressed in Unity `AudioSettings.dspTime` units. The scheduler accepts calls from worker threads, orders out-of-order arrivals, rejects expired, invalid or wrong-generation frames, and bounds pending work to 256 frames. On the Unity main thread it applies the newest frame whose timestamp is due before the facial driver's blendshape update.

`SubmitReset()` clears queued frames, increments `CurrentGeneration`, and schedules a face reset. The provider must capture the new generation for the next utterance. A delayed callback carrying the prior generation is rejected even if its DSP timestamp is in the future; a frame carrying the current generation is accepted if it is otherwise valid. This closes the race where a late callback from an interrupted utterance arrives after the reset.

The provider must map its audio playback timeline into the same DSP clock. Do not pass wall-clock timestamps or raw network arrival times. The scheduler selects due frames but does not synthesize visemes, resample audio, or interpolate a phoneme timeline; the facial driver's blend smoothing handles visual transitions. The 256-frame bound is a safety cap, not a recommended look-ahead duration.

## Asset naming

The runtime recognizes common Oculus/ARKit-style naming fragments for supported visemes and expressions. Character artists must retain semantic names in imported meshes and provide a mapping manifest for any custom naming convention.

The imported face must contain dedicated, non-conflicting channels. Do not reuse the same blendshape for a viseme and an emotion: simultaneous systems would compete for the same weight.

## Integration sequence

1. Import a commercially licensed full-body character with a facial rig and documented source.
2. Confirm the face mesh exposes the required viseme, expression and blink channels.
3. Add `AvatarFacialAnimationDriver` to the character root or a child in the same hierarchy.
4. Implement a provider adapter that converts partial speech/phoneme timing into `AvatarFaceFrame`; use `AvatarTimestampedFaceFrameScheduler` with DSP timestamps when audio synchronization is available, or `AvatarFaceFrameMailbox` for latest-state handoff.
5. Reset to Silence/Neutral when audio ends, is cancelled, the user interrupts, or the session disconnects.
6. Profile blendshape updates with the Animator and crowd LOD system on Android.

## Known limitations

- This is a facial animation input sink, not a conversational AI implementation.
- No live AI provider, speech recognition, speech synthesis, streaming audio, barge-in or viseme source is connected yet.
- Blendshape names are best-effort aliases; production assets need explicit rig validation and visual tuning.
- Coarticulation and overlapping phoneme blending are not implemented yet. The timestamp scheduler applies due frames but does not interpolate a timestamped phoneme curve; the latest-state mailbox remains intentionally coalescing.
- The current code has not been compiled in Unity or profiled on a physical Android device.

## Acceptance

A real runtime test must show an authored face mesh responding to streamed visemes and expressions while the body Animator runs. Validate phoneme timing, transitions, expression overlap, interruption reset, LOD behaviour, memory and frame time on a representative Android device. Source-contract tests alone do not constitute visual or runtime acceptance.
