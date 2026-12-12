using System;

namespace UCENO.VirtualWorld
{
    /// <summary>
    /// Platform boundary for decoded/scheduled output audio. Implementations own
    /// codec decoding, platform audio buffers and actual playback scheduling.
    /// The returned timestamp must be the real playback start on Unity's DSP clock.
    /// </summary>
    public interface IAvatarAudioPlaybackSink
    {
        bool TrySchedule(AvatarRealtimeAudioPacket packet, out double scheduledStartDspTime);
        void CancelUtterance(string sessionId, string utteranceId);
        void StopSession(string sessionId);
    }

    public enum AvatarAudioOutputState
    {
        Idle,
        Active,
        Faulted,
        Closed
    }

    /// <summary>
    /// Bounded output-stream consumer. It accepts only packets for one active
    /// session/utterance, delegates decoding and playback to a platform sink,
    /// and publishes the actual DSP start for atomic viseme-timeline submission.
    /// This class performs no network I/O and contains no Unity API calls.
    /// </summary>
    public sealed class AvatarRealtimeAudioOutputPump
    {
        private readonly AvatarRealtimeAudioPacketBuffer buffer;
        private readonly IAvatarAudioPlaybackSink playbackSink;
        private string sessionId;
        private string streamId;
        private string utteranceId;
        private double lastScheduledEndDspTime;
        private bool hasScheduledChunk;

        public AvatarAudioOutputState State { get; private set; } = AvatarAudioOutputState.Idle;
        public long ScheduledChunkCount { get; private set; }
        public long RejectedPacketCount { get; private set; }
        public string LastError { get; private set; }

        /// <summary>
        /// Raised after the sink schedules a chunk and returns its actual DSP start.
        /// Subscribers should submit the matching viseme chunk against this clock.
        /// </summary>
        public event Action<AvatarRealtimeAudioPacket, double> ChunkScheduled;
        public event Action PlaybackFailed;

        public AvatarRealtimeAudioOutputPump(
            IAvatarAudioPlaybackSink playbackSink,
            int maxPackets,
            int maxBytes,
            int maxBufferedDurationMilliseconds = 1000)
        {
            this.playbackSink = playbackSink ?? throw new ArgumentNullException(nameof(playbackSink));
            buffer = new AvatarRealtimeAudioPacketBuffer(maxPackets, maxBytes, maxBufferedDurationMilliseconds);
        }

        public bool BeginUtterance(string acceptedSessionId, string outputStreamId, string assistantUtteranceId)
        {
            if (State == AvatarAudioOutputState.Active ||
                State == AvatarAudioOutputState.Faulted ||
                string.IsNullOrWhiteSpace(acceptedSessionId) || acceptedSessionId.Length > 128 ||
                string.IsNullOrWhiteSpace(outputStreamId) || outputStreamId.Length > 128 ||
                string.IsNullOrWhiteSpace(assistantUtteranceId) || assistantUtteranceId.Length > 128)
                return false;

            sessionId = acceptedSessionId;
            streamId = outputStreamId;
            utteranceId = assistantUtteranceId;
            LastError = null;
            ScheduledChunkCount = 0;
            RejectedPacketCount = 0;
            lastScheduledEndDspTime = 0d;
            hasScheduledChunk = false;
            State = AvatarAudioOutputState.Active;
            return true;
        }

        public bool TryEnqueue(AvatarRealtimeAudioPacket packet)
        {
            if (State != AvatarAudioOutputState.Active || packet == null ||
                packet.Direction != AvatarAudioDirection.Output ||
                !string.Equals(packet.SessionId, sessionId, StringComparison.Ordinal) ||
                !string.Equals(packet.StreamId, streamId, StringComparison.Ordinal) ||
                !string.Equals(packet.UtteranceId, utteranceId, StringComparison.Ordinal))
            {
                RejectedPacketCount++;
                return false;
            }

            if (!buffer.TryEnqueue(packet))
            {
                RejectedPacketCount++;
                return false;
            }

            return true;
        }

        /// <summary>
        /// Schedule at most maxPackets queued chunks. A sink failure or invalid DSP
        /// timestamp stops the session output; the pump never invents a clock value.
        /// </summary>
        public int Pump(int maxPackets)
        {
            if (State != AvatarAudioOutputState.Active || maxPackets < 1) return 0;

            int scheduled = 0;
            while (scheduled < maxPackets && buffer.TryDequeue(out var packet))
            {
                if (!string.Equals(packet.SessionId, sessionId, StringComparison.Ordinal) ||
                    !string.Equals(packet.StreamId, streamId, StringComparison.Ordinal) ||
                    !string.Equals(packet.UtteranceId, utteranceId, StringComparison.Ordinal))
                {
                    RejectedPacketCount++;
                    continue;
                }

                double dspStart;
                bool accepted;
                try
                {
                    accepted = playbackSink.TrySchedule(packet, out dspStart);
                }
                catch (Exception exception)
                {
                    Fault("Playback sink threw: " + exception.GetType().Name);
                    break;
                }

                if (!accepted || double.IsNaN(dspStart) || double.IsInfinity(dspStart) || dspStart < 0d)
                {
                    Fault("Playback sink rejected a chunk or returned an invalid DSP start time.");
                    break;
                }

                // Audio and its viseme timeline must remain ordered on the same DSP clock.
                // A later chunk may contain a gap, but it must never overlap or move backwards.
                if (hasScheduledChunk && dspStart + 0.000001d < lastScheduledEndDspTime)
                {
                    Fault("Playback sink returned an overlapping or out-of-order DSP start time.");
                    break;
                }

                lastScheduledEndDspTime = dspStart + packet.DurationMilliseconds / 1000d;
                hasScheduledChunk = true;
                ScheduledChunkCount++;
                scheduled++;
                try
                {
                    ChunkScheduled?.Invoke(packet, dspStart);
                }
                catch (Exception exception)
                {
                    Fault("Chunk-scheduled subscriber failed: " + exception.GetType().Name);
                    break;
                }
            }

            return scheduled;
        }

        public void CancelUtterance()
        {
            if (State != AvatarAudioOutputState.Active) return;
            string oldSession = sessionId;
            string oldStream = streamId;
            string oldUtterance = utteranceId;
            State = AvatarAudioOutputState.Closed;
            buffer.ForgetStream(oldSession, oldStream);
            try
            {
                playbackSink.CancelUtterance(oldSession, oldUtterance);
            }
            catch (Exception exception)
            {
                LastError = "Playback cancellation failed: " + exception.GetType().Name;
            }
            finally
            {
                ClearIdentity();
            }
        }

        public void CloseSession()
        {
            if (State == AvatarAudioOutputState.Closed) return;
            string oldSession = sessionId;
            string oldStream = streamId;
            State = AvatarAudioOutputState.Closed;
            if (!string.IsNullOrEmpty(oldSession))
            {
                if (!string.IsNullOrEmpty(oldStream)) buffer.ForgetStream(oldSession, oldStream);
                try
                {
                    playbackSink.StopSession(oldSession);
                }
                catch (Exception exception)
                {
                    LastError = "Playback session stop failed: " + exception.GetType().Name;
                }
            }
            ClearIdentity();
        }

        private void Fault(string reason)
        {
            LastError = reason;
            State = AvatarAudioOutputState.Faulted;
            if (!string.IsNullOrEmpty(sessionId) && !string.IsNullOrEmpty(streamId))
                buffer.ForgetStream(sessionId, streamId);
            try
            {
                if (!string.IsNullOrEmpty(sessionId))
                    playbackSink.CancelUtterance(sessionId, utteranceId);
            }
            catch (Exception exception)
            {
                LastError += " Cancellation also failed: " + exception.GetType().Name;
            }

            try
            {
                PlaybackFailed?.Invoke();
            }
            catch (Exception exception)
            {
                LastError += " Failure subscriber also failed: " + exception.GetType().Name;
            }
            finally
            {
                ClearIdentity();
            }
        }

        private void ClearIdentity()
        {
            sessionId = null;
            streamId = null;
            utteranceId = null;
        }
    }
}
