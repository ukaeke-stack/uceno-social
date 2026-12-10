using System;
using System.Collections;
using System.Collections.Generic;
using UnityEngine;

namespace UCENO.VirtualWorld
{
    /// <summary>
    /// Unity main-thread playback sink for PCM assistant output. It decodes each
    /// packet, creates a short-lived AudioClip, and schedules it on Unity's DSP clock.
    /// The returned timestamp is the exact value passed to AudioSource.PlayScheduled.
    /// </summary>
    [DisallowMultipleComponent]
    public sealed class AvatarRealtimeAudioUnitySink : MonoBehaviour, IAvatarAudioPlaybackSink
    {
        [SerializeField, Min(0.02f)] private float schedulingLeadSeconds = 0.06f;
        [SerializeField, Range(0f, 1f)] private float outputVolume = 1f;
        [SerializeField] private bool spatializeOutput;

        private sealed class ScheduledChunk
        {
            public string SessionId;
            public string UtteranceId;
            public AudioSource Source;
            public AudioClip Clip;
        }

        private readonly Dictionary<string, List<ScheduledChunk>> chunksByUtterance =
            new Dictionary<string, List<ScheduledChunk>>(StringComparer.Ordinal);
        private readonly Dictionary<string, double> nextDspStartByUtterance =
            new Dictionary<string, double>(StringComparer.Ordinal);

        private static string MakeKey(string sessionId, string utteranceId)
        {
            return sessionId.Length + ":" + sessionId + utteranceId.Length + ":" + utteranceId;
        }

        /// <summary>
        /// Must be called on Unity's main thread. Encoded codecs, invalid channel
        /// layouts and malformed PCM are rejected without scheduling partial audio.
        /// </summary>
        public bool TrySchedule(AvatarRealtimeAudioPacket packet, out double scheduledStartDspTime)
        {
            scheduledStartDspTime = 0d;
            if (!this || !isActiveAndEnabled || packet == null ||
                packet.Direction != AvatarAudioDirection.Output ||
                packet.Channels < 1 || packet.Channels > 2)
                return false;

            float[] samples;
            string decodeError;
            if (!AvatarPcmAudioDecoder.TryDecode(packet, out samples, out decodeError))
                return false;

            int frames = samples.Length / packet.Channels;
            if (frames < 1 || frames > packet.SampleRateHz * 0.12f + 1f)
                return false;

            string key = MakeKey(packet.SessionId, packet.UtteranceId);
            double now = AudioSettings.dspTime;
            if (double.IsNaN(now) || double.IsInfinity(now) || now < 0d)
                return false;

            double earliest = now + Math.Max(0.02d, schedulingLeadSeconds);
            double start = earliest;
            double previousEnd;
            if (nextDspStartByUtterance.TryGetValue(key, out previousEnd))
                start = Math.Max(earliest, previousEnd);

            AudioClip clip = null;
            GameObject sourceObject = null;
            try
            {
                clip = AudioClip.Create(
                    "UCENO_AI_" + packet.UtteranceId,
                    frames,
                    packet.Channels,
                    packet.SampleRateHz,
                    false,
                    false);

                if (clip == null || !clip.SetData(samples, 0))
                {
                    if (clip != null) Destroy(clip);
                    return false;
                }

                sourceObject = new GameObject("UCENO_AI_AudioChunk");
                sourceObject.transform.SetParent(transform, false);
                AudioSource source = sourceObject.AddComponent<AudioSource>();
                source.playOnAwake = false;
                source.loop = false;
                source.volume = Mathf.Clamp01(outputVolume);
                source.spatialBlend = spatializeOutput ? 1f : 0f;
                source.clip = clip;
                source.PlayScheduled(start);

                var chunk = new ScheduledChunk
                {
                    SessionId = packet.SessionId,
                    UtteranceId = packet.UtteranceId,
                    Source = source,
                    Clip = clip
                };

                List<ScheduledChunk> list;
                if (!chunksByUtterance.TryGetValue(key, out list))
                {
                    list = new List<ScheduledChunk>();
                    chunksByUtterance.Add(key, list);
                }
                list.Add(chunk);

                double duration = (double)frames / packet.SampleRateHz;
                scheduledStartDspTime = start;
                nextDspStartByUtterance[key] = start + duration;
                StartCoroutine(ReleaseAfterPlayback(key, chunk, start + duration + 0.35d));
                return true;
            }
            catch (Exception)
            {
                if (sourceObject != null) Destroy(sourceObject);
                if (clip != null) Destroy(clip);
                return false;
            }
        }

        private IEnumerator ReleaseAfterPlayback(string key, ScheduledChunk chunk, double scheduledEndDspTime)
        {
            // Wait against the same DSP clock as PlayScheduled. A backlog can place
            // a chunk well in the future; a wall-clock delay from enqueue time would
            // otherwise destroy its clip before playback begins.
            while (chunk.Source != null && AudioSettings.dspTime < scheduledEndDspTime)
                yield return null;

            RemoveChunk(key, chunk, false);
        }

        private void RemoveChunk(string key, ScheduledChunk chunk, bool stop)
        {
            List<ScheduledChunk> list;
            if (chunksByUtterance.TryGetValue(key, out list))
            {
                list.Remove(chunk);
                if (list.Count == 0)
                {
                    chunksByUtterance.Remove(key);
                    nextDspStartByUtterance.Remove(key);
                }
            }

            if (chunk.Source != null)
            {
                if (stop) chunk.Source.Stop();
                chunk.Source.clip = null;
                Destroy(chunk.Source.gameObject);
            }
            if (chunk.Clip != null) Destroy(chunk.Clip);
        }

        public void CancelUtterance(string sessionId, string utteranceId)
        {
            if (string.IsNullOrEmpty(sessionId) || string.IsNullOrEmpty(utteranceId))
                return;

            string key = MakeKey(sessionId, utteranceId);
            List<ScheduledChunk> list;
            if (chunksByUtterance.TryGetValue(key, out list))
            {
                var snapshot = list.ToArray();
                for (int i = 0; i < snapshot.Length; i++)
                    RemoveChunk(key, snapshot[i], true);
            }
            nextDspStartByUtterance.Remove(key);
        }

        public void StopSession(string sessionId)
        {
            if (string.IsNullOrEmpty(sessionId)) return;

            var keys = new List<string>();
            foreach (KeyValuePair<string, List<ScheduledChunk>> pair in chunksByUtterance)
            {
                if (pair.Value.Count > 0 && pair.Value[0].SessionId == sessionId)
                    keys.Add(pair.Key);
            }

            for (int i = 0; i < keys.Count; i++)
            {
                List<ScheduledChunk> list;
                if (!chunksByUtterance.TryGetValue(keys[i], out list)) continue;
                var snapshot = list.ToArray();
                for (int j = 0; j < snapshot.Length; j++)
                    RemoveChunk(keys[i], snapshot[j], true);
                nextDspStartByUtterance.Remove(keys[i]);
            }
        }

        private void OnDisable()
        {
            var keys = new List<string>(chunksByUtterance.Keys);
            for (int i = 0; i < keys.Count; i++)
            {
                List<ScheduledChunk> list;
                if (!chunksByUtterance.TryGetValue(keys[i], out list)) continue;
                var snapshot = list.ToArray();
                for (int j = 0; j < snapshot.Length; j++)
                    RemoveChunk(keys[i], snapshot[j], true);
            }
            nextDspStartByUtterance.Clear();
        }
    }
}
