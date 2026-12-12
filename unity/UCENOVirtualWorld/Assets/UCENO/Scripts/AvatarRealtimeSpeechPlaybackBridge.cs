using System;
using System.Collections.Generic;
using UnityEngine;

namespace UCENO.VirtualWorld
{
    /// <summary>
    /// Couples provider-aligned audio and viseme chunks. The cue payload is stored
    /// before audio enters the provider queue; when Unity schedules that audio, the
    /// exact returned DSP start anchors the matching facial timeline.
    /// </summary>
    [DisallowMultipleComponent]
    public sealed class AvatarRealtimeSpeechPlaybackBridge : MonoBehaviour
    {
        private const int MaxPendingAlignedChunks = 64;

        [SerializeField] private AvatarRealtimeAudioOutputDriver outputDriver;
        [SerializeField] private AvatarTimestampedFaceFrameScheduler faceScheduler;

        private sealed class PendingVisemes
        {
            public AvatarSpeechVisemeCue[] Cues;
            public float TransitionSeconds;
            public int FaceGeneration;
        }

        private readonly object gate = new object();
        private readonly Dictionary<string, PendingVisemes> pendingVisemes =
            new Dictionary<string, PendingVisemes>(StringComparer.Ordinal);

        private void Awake()
        {
            if (outputDriver == null)
                outputDriver = GetComponent<AvatarRealtimeAudioOutputDriver>();
            if (faceScheduler == null)
                faceScheduler = GetComponent<AvatarTimestampedFaceFrameScheduler>();

            if (outputDriver == null || faceScheduler == null)
            {
                Debug.LogError("UCENO aligned speech playback requires an output driver and face scheduler.", this);
                enabled = false;
                return;
            }

            SubscribeToOutput();
        }

        private void OnEnable()
        {
            SubscribeToOutput();
        }

        private void SubscribeToOutput()
        {
            if (outputDriver != null)
            {
                outputDriver.ChunkScheduled -= OnChunkScheduled;
                outputDriver.ChunkScheduled += OnChunkScheduled;
                outputDriver.PlaybackFailed -= OnPlaybackFailed;
                outputDriver.PlaybackFailed += OnPlaybackFailed;
            }
        }

        public bool BeginUtterance(string sessionId, string streamId, string utteranceId)
        {
            if (outputDriver == null ||
                !outputDriver.BeginUtterance(sessionId, streamId, utteranceId))
                return false;
            ClearPendingVisemes();
            return true;
        }

        /// <summary>
        /// Thread-safe aligned ingress. Submit the viseme cues with their matching
        /// audio packet as one operation; the cues are registered before audio ingress.
        /// </summary>
        public bool SubmitAlignedOutputChunk(
            AvatarRealtimeAudioPacket packet,
            IReadOnlyList<AvatarSpeechVisemeCue> cues,
            float transitionSeconds,
            int faceGeneration,
            int outputGeneration)
        {
            if (outputDriver == null || packet == null || cues == null ||
                packet.Direction != AvatarAudioDirection.Output ||
                cues.Count == 0 || cues.Count > AvatarSpeechDspTimeline.MaxFramesPerChunk ||
                float.IsNaN(transitionSeconds) || float.IsInfinity(transitionSeconds) ||
                transitionSeconds < 0f)
                return false;

            var copied = new AvatarSpeechVisemeCue[cues.Count];
            double previousOffset = -1d;
            for (int i = 0; i < cues.Count; i++)
            {
                AvatarSpeechVisemeCue cue = cues[i];
                if (double.IsNaN(cue.OffsetSeconds) || double.IsInfinity(cue.OffsetSeconds) ||
                    cue.OffsetSeconds < 0d || cue.OffsetSeconds <= previousOffset ||
                    !Enum.IsDefined(typeof(AvatarViseme), cue.Viseme) ||
                    float.IsNaN(cue.Weight) || float.IsInfinity(cue.Weight) ||
                    cue.Weight < 0f || cue.Weight > 1f)
                    return false;

                if (cue.OffsetSeconds >= packet.DurationMilliseconds / 1000d)
                    return false;
                copied[i] = cue;
                previousOffset = cue.OffsetSeconds;
            }

            string key = MakeKey(packet);
            lock (gate)
            {
                if (pendingVisemes.Count >= MaxPendingAlignedChunks || pendingVisemes.ContainsKey(key))
                    return false;

                pendingVisemes.Add(key, new PendingVisemes
                {
                    Cues = copied,
                    TransitionSeconds = transitionSeconds,
                    FaceGeneration = faceGeneration
                });
            }

            if (outputDriver.SubmitOutputPacket(packet, outputGeneration))
                return true;

            lock (gate) pendingVisemes.Remove(key);
            return false;
        }

        private void OnChunkScheduled(AvatarRealtimeAudioPacket packet, double dspStart)
        {
            PendingVisemes aligned;
            string key = MakeKey(packet);
            lock (gate)
            {
                if (!pendingVisemes.TryGetValue(key, out aligned))
                {
                    Debug.LogError("Scheduled UCENO speech chunk has no matching viseme payload.", this);
                    CancelUtterance();
                    return;
                }
                pendingVisemes.Remove(key);
            }

            int submitted = AvatarSpeechDspTimeline.SubmitVisemeChunk(
                faceScheduler,
                aligned.Cues,
                dspStart,
                packet.DurationMilliseconds / 1000d,
                aligned.TransitionSeconds,
                aligned.FaceGeneration);

            if (submitted != aligned.Cues.Length)
            {
                Debug.LogError("UCENO rejected an audio-aligned viseme timeline; cancelling utterance.", this);
                CancelUtterance();
            }
        }

        // An audio-device reconfiguration can invalidate queued PlayScheduled audio as
        // well as restart the DSP clock. Cancel the active output generation and discard
        // unmatched viseme cues; the face scheduler independently resets its DSP epoch.
        private void OnAudioConfigurationChanged(bool deviceWasChanged)
        {
            ClearPendingVisemes();
            if (outputDriver != null)
                outputDriver.CancelUtterance();
        }

        private void OnPlaybackFailed()
        {
            ClearPendingVisemes();
            if (faceScheduler != null)
                faceScheduler.SubmitReset();
        }

        public void CancelUtterance()
        {
            ClearPendingVisemes();
            if (outputDriver != null) outputDriver.CancelUtterance();
            if (faceScheduler != null) faceScheduler.SubmitReset();
        }

        public void CloseSession()
        {
            ClearPendingVisemes();
            if (outputDriver != null) outputDriver.CloseSession();
            if (faceScheduler != null) faceScheduler.SubmitReset();
        }

        private static string MakeKey(AvatarRealtimeAudioPacket packet)
        {
            return packet.SessionId.Length + ":" + packet.SessionId +
                   packet.StreamId.Length + ":" + packet.StreamId +
                   packet.UtteranceId.Length + ":" + packet.UtteranceId +
                   ":" + packet.Sequence;
        }

        private void ClearPendingVisemes()
        {
            lock (gate) pendingVisemes.Clear();
        }

        private void OnDisable()
        {
            ClearPendingVisemes();
            if (outputDriver != null)
            {
                outputDriver.ChunkScheduled -= OnChunkScheduled;
                outputDriver.PlaybackFailed -= OnPlaybackFailed;
                outputDriver.CancelUtterance();
            }
            if (faceScheduler != null)
                faceScheduler.SubmitReset();
        }

        private void OnDestroy()
        {
            if (outputDriver != null)
            {
                outputDriver.ChunkScheduled -= OnChunkScheduled;
                outputDriver.PlaybackFailed -= OnPlaybackFailed;
            }
        }
    }
}
