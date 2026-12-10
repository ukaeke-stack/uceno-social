using System;
using System.Runtime.InteropServices;

namespace UCENO.VirtualWorld
{
    /// <summary>
    /// Converts validated PCM output packets into interleaved normalized float
    /// samples for a platform playback sink. Opus is deliberately rejected:
    /// it requires a real Opus decoder and must never be treated as PCM.
    /// </summary>
    public static class AvatarPcmAudioDecoder
    {
        public const int DefaultMaxDecodedSamples = 192000 * 2 * 2;

        [StructLayout(LayoutKind.Explicit)]
        private struct FloatBits
        {
            [FieldOffset(0)] public int Bits;
            [FieldOffset(0)] public float Value;
        }

        /// <summary>
        /// Decode one PCM16 or PCMFloat32 packet. The sample limit is checked
        /// before allocation; malformed, oversized, non-finite or unsupported
        /// payloads return false and no partial output.
        /// </summary>
        public static bool TryDecode(
            AvatarRealtimeAudioPacket packet,
            out float[] interleavedSamples,
            out string error,
            int maxDecodedSamples = DefaultMaxDecodedSamples)
        {
            interleavedSamples = null;
            error = null;

            if (packet == null)
            {
                error = "Audio packet is missing.";
                return false;
            }

            if (maxDecodedSamples < 1)
            {
                error = "Decoded sample limit must be positive.";
                return false;
            }

            if (packet.Direction != AvatarAudioDirection.Output)
            {
                error = "Only output-direction packets can be decoded for playback.";
                return false;
            }

            if (packet.Codec != AvatarAudioCodec.Pcm16 &&
                packet.Codec != AvatarAudioCodec.PcmFloat32)
            {
                error = "Unsupported codec; Opus requires a dedicated decoder.";
                return false;
            }

            int bytesPerSample = packet.Codec == AvatarAudioCodec.Pcm16 ? 2 : 4;
            if ((packet.Codec == AvatarAudioCodec.Pcm16 &&
                 packet.SampleFormat != AvatarAudioSampleFormat.Signed16) ||
                (packet.Codec == AvatarAudioCodec.PcmFloat32 &&
                 packet.SampleFormat != AvatarAudioSampleFormat.Float32))
            {
                error = "Codec and sample format do not match.";
                return false;
            }

            long frameNumerator = (long)packet.SampleRateHz * packet.DurationMilliseconds;
            if (frameNumerator % 1000 != 0)
            {
                error = "Packet duration does not represent a whole PCM frame count.";
                return false;
            }

            long frames = frameNumerator / 1000;
            long sampleCount = frames * packet.Channels;
            long expectedBytes = sampleCount * bytesPerSample;
            if (frames <= 0 || sampleCount <= 0 ||
                sampleCount > maxDecodedSamples ||
                expectedBytes != packet.PayloadLength)
            {
                error = "PCM payload dimensions exceed limits or do not match packet metadata.";
                return false;
            }

            byte[] payload = packet.CopyPayload();
            var decoded = new float[(int)sampleCount];

            if (packet.Codec == AvatarAudioCodec.Pcm16)
            {
                for (int i = 0, offset = 0; i < decoded.Length; i++, offset += 2)
                {
                    int signed = payload[offset] | (payload[offset + 1] << 8);
                    if ((signed & 0x8000) != 0) signed -= 0x10000;
                    decoded[i] = signed / 32768f;
                }
            }
            else
            {
                for (int i = 0, offset = 0; i < decoded.Length; i++, offset += 4)
                {
                    int bits = payload[offset] |
                               (payload[offset + 1] << 8) |
                               (payload[offset + 2] << 16) |
                               (payload[offset + 3] << 24);
                    var value = new FloatBits { Bits = bits };
                    if (float.IsNaN(value.Value) || float.IsInfinity(value.Value))
                    {
                        error = "PCM float payload contains a non-finite sample.";
                        return false;
                    }

                    decoded[i] = value.Value < -1f ? -1f : value.Value > 1f ? 1f : value.Value;
                }
            }

            interleavedSamples = decoded;
            return true;
        }
    }
}
