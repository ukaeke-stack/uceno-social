using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.Audio;

namespace UCENO.VirtualWorld
{
    /// <summary>
    /// Unity-main-thread PCM playback sink. Each packet gets its own short-lived
    /// AudioSource so scheduling a later chunk never replaces a clip that is
    /// already queued for playback on another source.
    ///
    /// Call TrySchedule, CancelUtterance and StopSession from Unity's main thread.
    /// Network/provider callbacks must enqueue packets for a main-thread pump.
    /// </summary>
    [DisallowMultipleComponent]
    public sealed class AvatarUnityPcmPlaybackSink : MonoBehaviour, IAvatarAudioPlaybackSink
    {
        [Serializable]
        private sealed class ScheduledVoiceChunk
        {
            public string SessionId;
            public string UtteranceId;
            public GameObject GameObject;
            public AudioSource Source;
            public AudioClip Clip;
            public double EndDspTime;
        }

        [SerializeField, Min(0.02f)]
        private float schedulingLeadSeconds = 0.08f;

        [SerializeField, Range(0f, 1f)]
        private float outputVolume = 1f;

        [SerializeField]
        private AudioMixerGroup outputMixerGroup;

        private readonly List<ScheduledVoiceChunk> scheduled =
            new List<ScheduledVoiceChunk>();

        private string activeSessionId;
        private string activeUtteranceId;
        private double nextDspStart;
        private bool hasScheduledChunk;

        public string LastError { get; private set; }

        private void Update()
        {
            double now = AudioSettings.dspTime;
            for (int i = scheduled.Count - 1; i >= 0; i--)
            {
                ScheduledVoiceChunk chunk = scheduled[i];
                if (chunk == null || now < chunk.EndDspTime + 0.05d)
                    continue;

                ReleaseChunk(chunk, false);
                scheduled.RemoveAt(i);
            }
        }

        public bool TrySchedule(
            AvatarRealtimeAudioPacket packet,
            out double scheduledStartDspTime)
        {
            scheduledStartDspTime = 0d;
            LastError = null;

            if (!Application.isPlaying || packet == null ||
                packet.Direction != AvatarAudioDirection.Output ||
                string.IsNullOrWhiteSpace(packet.SessionId) ||
                string.IsNullOrWhiteSpace(packet.UtteranceId))
            {
                LastError = "Playback requires a playing Unity scene and a valid output packet.";
                return false;
            }

            if (activeSessionId != null &&
                (!string.Equals(activeSessionId, packet.SessionId, StringComparison.Ordinal) ||
                 !string.Equals(activeUtteranceId, packet.UtteranceId, StringComparison.Ordinal)))
            {
                LastError = "A different session or utterance already owns this sink.";
                return false;
            }

            if (!AvatarPcmAudioDecoder.TryDecode(packet, out float[] samples, out string decodeError))
            {
                LastError = decodeError ?? "PCM decoding failed.";
                return false;
            }

            int frames = samples.Length / packet.Channels;
            if (frames <= 0 || samples.Length != frames * packet.Channels)
            {
                LastError = "Decoded PCM sample count is not channel aligned.";
                return false;
            }

            GameObject chunkObject = null;
            AudioClip clip = null;
            try
            {
                clip = AudioClip.Create(
                    "UCENO_Voice_" + packet.Sequence,
                    frames,
                    packet.Channels,
                    packet.SampleRateHz,
                    false);

                if (clip == null || !clip.SetData(samples, 0))
                {
                    if (clip != null) Destroy(clip);
                    LastError = "Unity rejected the decoded PCM clip data.";
                    return false;
                }

                chunkObject = new GameObject("UCENO scheduled voice chunk");
                chunkObject.transform.SetParent(transform, false);

                AudioSource source = chunkObject.AddComponent<AudioSource>();
                source.playOnAwake = false;
                source.loop = false;
                source.spatialBlend = 0f;
                source.volume = Mathf.Clamp01(outputVolume);
                source.outputAudioMixerGroup = outputMixerGroup;
                source.clip = clip;

                double now = AudioSettings.dspTime;
                double earliest = now + Math.Max(0.02d, schedulingLeadSeconds);
                double start = hasScheduledChunk && nextDspStart > earliest
                    ? nextDspStart
                    : earliest;
                double end = start + packet.DurationMilliseconds / 1000d;

                if (double.IsNaN(start) || double.IsInfinity(start) ||
                    double.IsNaN(end) || double.IsInfinity(end) || end <= start)
                {
                    Destroy(chunkObject);
                    Destroy(clip);
                    LastError = "Unity DSP clock returned an invalid playback interval.";
                    return false;
                }

                source.PlayScheduled(start);

                scheduled.Add(new ScheduledVoiceChunk
                {
                    SessionId = packet.SessionId,
                    UtteranceId = packet.UtteranceId,
                    GameObject = chunkObject,
                    Source = source,
                    Clip = clip,
                    EndDspTime = end
                });

                activeSessionId = packet.SessionId;
                activeUtteranceId = packet.UtteranceId;
                nextDspStart = end;
                hasScheduledChunk = true;
                scheduledStartDspTime = start;
                return true;
            }
            catch (Exception exception)
            {
                if (chunkObject != null) Destroy(chunkObject);
                if (clip != null) Destroy(clip);
                LastError = "Unity audio scheduling failed: " + exception.GetType().Name;
                return false;
            }
        }

        public void CancelUtterance(string sessionId, string utteranceId)
        {
            if (string.IsNullOrEmpty(sessionId) || string.IsNullOrEmpty(utteranceId))
                return;

            for (int i = scheduled.Count - 1; i >= 0; i--)
            {
                ScheduledVoiceChunk chunk = scheduled[i];
                if (!string.Equals(chunk.SessionId, sessionId, StringComparison.Ordinal) ||
                    !string.Equals(chunk.UtteranceId, utteranceId, StringComparison.Ordinal))
                    continue;

                ReleaseChunk(chunk, true);
                scheduled.RemoveAt(i);
            }

            if (string.Equals(activeSessionId, sessionId, StringComparison.Ordinal) &&
                string.Equals(activeUtteranceId, utteranceId, StringComparison.Ordinal))
                ClearActiveUtterance();
        }

        public void StopSession(string sessionId)
        {
            if (string.IsNullOrEmpty(sessionId)) return;

            for (int i = scheduled.Count - 1; i >= 0; i--)
            {
                ScheduledVoiceChunk chunk = scheduled[i];
                if (!string.Equals(chunk.SessionId, sessionId, StringComparison.Ordinal))
                    continue;

                ReleaseChunk(chunk, true);
                scheduled.RemoveAt(i);
            }

            if (string.Equals(activeSessionId, sessionId, StringComparison.Ordinal))
                ClearActiveUtterance();
        }

        private void OnDisable()
        {
            for (int i = scheduled.Count - 1; i >= 0; i--)
                ReleaseChunk(scheduled[i], true);

            scheduled.Clear();
            ClearActiveUtterance();
        }

        private static void ReleaseChunk(ScheduledVoiceChunk chunk, bool stop)
        {
            if (chunk == null) return;
            if (stop && chunk.Source != null)
                chunk.Source.Stop();
            if (chunk.Clip != null)
                Destroy(chunk.Clip);
            if (chunk.GameObject != null)
                Destroy(chunk.GameObject);
        }

        private void ClearActiveUtterance()
        {
            activeSessionId = null;
            activeUtteranceId = null;
            nextDspStart = 0d;
            hasScheduledChunk = false;
        }
    }
}
