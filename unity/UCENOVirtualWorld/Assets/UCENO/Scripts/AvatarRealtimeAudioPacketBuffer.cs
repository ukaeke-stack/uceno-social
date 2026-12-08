using System;
using System.Collections.Generic;

namespace UCENO.VirtualWorld
{
    public enum AvatarAudioDirection { Input, Output }
    public enum AvatarAudioCodec { Pcm16, PcmFloat32, Opus }
    public enum AvatarAudioSampleFormat { Signed16, Float32, Encoded }

    /// <summary>
    /// Immutable validated audio packet. Payload bytes are copied on creation and
    /// again when exposed, preventing callers from mutating queued transport data.
    /// This class does not perform network I/O, codec decoding, or audio playback.
    /// </summary>
    public sealed class AvatarRealtimeAudioPacket
    {
        private readonly byte[] payload;

        public string SessionId { get; }
        public string StreamId { get; }
        public string UtteranceId { get; }
        public long Sequence { get; }
        public AvatarAudioDirection Direction { get; }
        public AvatarAudioCodec Codec { get; }
        public AvatarAudioSampleFormat SampleFormat { get; }
        public int SampleRateHz { get; }
        public int Channels { get; }
        public int DurationMilliseconds { get; }
        public int PayloadLength => payload.Length;
        public byte[] CopyPayload() => (byte[])payload.Clone();

        private AvatarRealtimeAudioPacket(
            string sessionId, string streamId, string utteranceId, long sequence,
            AvatarAudioDirection direction, AvatarAudioCodec codec,
            AvatarAudioSampleFormat sampleFormat, int sampleRateHz, int channels,
            int durationMilliseconds, byte[] bytes)
        {
            SessionId = sessionId;
            StreamId = streamId;
            UtteranceId = utteranceId;
            Sequence = sequence;
            Direction = direction;
            Codec = codec;
            SampleFormat = sampleFormat;
            SampleRateHz = sampleRateHz;
            Channels = channels;
            DurationMilliseconds = durationMilliseconds;
            payload = (byte[])bytes.Clone();
        }

        public static bool TryCreate(
            string sessionId, string streamId, string utteranceId, long sequence,
            AvatarAudioDirection direction, AvatarAudioCodec codec,
            AvatarAudioSampleFormat sampleFormat, int sampleRateHz, int channels,
            int durationMilliseconds, byte[] payload, int maxPayloadBytes,
            out AvatarRealtimeAudioPacket packet)
        {
            packet = null;
            if (string.IsNullOrWhiteSpace(sessionId) || sessionId.Length > 128 ||
                string.IsNullOrWhiteSpace(streamId) || streamId.Length > 128 ||
                (utteranceId != null && utteranceId.Length > 128) ||
                (direction != AvatarAudioDirection.Input && direction != AvatarAudioDirection.Output) ||
                !Enum.IsDefined(typeof(AvatarAudioCodec), codec) ||
                !Enum.IsDefined(typeof(AvatarAudioSampleFormat), sampleFormat) ||
                sequence < 0 || sampleRateHz < 8000 || sampleRateHz > 192000 ||
                channels < 1 || channels > 2 || durationMilliseconds < 1 ||
                durationMilliseconds > 120 || payload == null || payload.Length == 0 ||
                maxPayloadBytes < 1 || payload.Length > maxPayloadBytes)
                return false;

            if (direction == AvatarAudioDirection.Output &&
                string.IsNullOrWhiteSpace(utteranceId))
                return false;

            if ((codec == AvatarAudioCodec.Pcm16 &&
                 sampleFormat != AvatarAudioSampleFormat.Signed16) ||
                (codec == AvatarAudioCodec.PcmFloat32 &&
                 sampleFormat != AvatarAudioSampleFormat.Float32) ||
                (codec == AvatarAudioCodec.Opus &&
                 sampleFormat != AvatarAudioSampleFormat.Encoded))
                return false;

            if (codec == AvatarAudioCodec.Pcm16 || codec == AvatarAudioCodec.PcmFloat32)
            {
                int bytesPerSample = codec == AvatarAudioCodec.Pcm16 ? 2 : 4;
                long sampleFrameNumerator = (long)sampleRateHz * durationMilliseconds;
                if (sampleFrameNumerator % 1000 != 0) return false;
                long expected = sampleFrameNumerator / 1000 * channels * bytesPerSample;
                if (expected <= 0 || expected != payload.Length) return false;
            }

            packet = new AvatarRealtimeAudioPacket(
                sessionId, streamId, utteranceId, sequence, direction, codec,
                sampleFormat, sampleRateHz, channels, durationMilliseconds, payload);
            return true;
        }
    }

    /// <summary>
    /// Thread-safe bounded packet queue with per-stream monotonic sequence checks.
    /// A sequence gap is surfaced as a counter; packets are never silently renumbered.
    /// </summary>
    public sealed class AvatarRealtimeAudioPacketBuffer
    {
        private readonly object gate = new object();
        private readonly Queue<AvatarRealtimeAudioPacket> packets;
        private readonly Dictionary<string, long> lastSequenceByStream =
            new Dictionary<string, long>(StringComparer.Ordinal);
        private readonly int maxPackets;
        private readonly int maxBytes;
        private readonly int maxBufferedDurationMilliseconds;
        private int bufferedBytes;
        private int bufferedDurationMilliseconds;
        private long sequenceGapCount;

        public AvatarRealtimeAudioPacketBuffer(int maxPackets, int maxBytes, int maxBufferedDurationMilliseconds = 1000)
        {
            if (maxPackets < 1) throw new ArgumentOutOfRangeException(nameof(maxPackets));
            if (maxBytes < 1) throw new ArgumentOutOfRangeException(nameof(maxBytes));
            if (maxBufferedDurationMilliseconds < 1) throw new ArgumentOutOfRangeException(nameof(maxBufferedDurationMilliseconds));
            this.maxPackets = maxPackets;
            this.maxBytes = maxBytes;
            this.maxBufferedDurationMilliseconds = maxBufferedDurationMilliseconds;
            packets = new Queue<AvatarRealtimeAudioPacket>(maxPackets);
        }

        public int Count { get { lock (gate) return packets.Count; } }
        public int BufferedBytes { get { lock (gate) return bufferedBytes; } }
        public int BufferedDurationMilliseconds { get { lock (gate) return bufferedDurationMilliseconds; } }
        public long SequenceGapCount { get { lock (gate) return sequenceGapCount; } }

        public bool TryEnqueue(AvatarRealtimeAudioPacket packet)
        {
            if (packet == null) return false;
            lock (gate)
            {
                if (packet.PayloadLength > maxBytes ||
                    packet.DurationMilliseconds > maxBufferedDurationMilliseconds ||
                    packets.Count >= maxPackets ||
                    bufferedBytes > maxBytes - packet.PayloadLength ||
                    bufferedDurationMilliseconds > maxBufferedDurationMilliseconds - packet.DurationMilliseconds)
                    return false;

                string streamKey = packet.SessionId.Length + ":" + packet.SessionId + packet.StreamId;
                long previous;
                if (lastSequenceByStream.TryGetValue(streamKey, out previous))
                {
                    if (packet.Sequence <= previous) return false;
                    if (packet.Sequence - previous > 1)
                        AddSequenceGaps(packet.Sequence - previous - 1);
                }
                else if (packet.Sequence > 0)
                {
                    AddSequenceGaps(packet.Sequence);
                }

                lastSequenceByStream[streamKey] = packet.Sequence;
                packets.Enqueue(packet);
                bufferedBytes += packet.PayloadLength;
                bufferedDurationMilliseconds += packet.DurationMilliseconds;
                return true;
            }
        }

        public bool TryDequeue(out AvatarRealtimeAudioPacket packet)
        {
            lock (gate)
            {
                if (packets.Count == 0)
                {
                    packet = null;
                    return false;
                }

                packet = packets.Dequeue();
                bufferedBytes -= packet.PayloadLength;
                bufferedDurationMilliseconds -= packet.DurationMilliseconds;
                return true;
            }
        }

        private void AddSequenceGaps(long missing)
        {
            if (missing <= 0) return;
            sequenceGapCount = sequenceGapCount > long.MaxValue - missing
                ? long.MaxValue
                : sequenceGapCount + missing;
        }

        /// <summary>
        /// Dispose one stream's queued packets and sequence history. This is a
        /// local buffer operation; the caller must cancel the remote stream separately.
        /// </summary>
        public void ForgetStream(string sessionId, string streamId)
        {
            if (string.IsNullOrWhiteSpace(sessionId) || string.IsNullOrWhiteSpace(streamId))
                return;

            string key = sessionId.Length + ":" + sessionId + streamId;
            lock (gate)
            {
                lastSequenceByStream.Remove(key);
                int count = packets.Count;
                for (int i = 0; i < count; i++)
                {
                    AvatarRealtimeAudioPacket queued = packets.Dequeue();
                    if (string.Equals(queued.SessionId, sessionId, StringComparison.Ordinal) &&
                        string.Equals(queued.StreamId, streamId, StringComparison.Ordinal))
                    {
                        bufferedBytes -= queued.PayloadLength;
                        bufferedDurationMilliseconds -= queued.DurationMilliseconds;
                    }
                    else
                    {
                        packets.Enqueue(queued);
                    }
                }
            }
        }
    }
}
