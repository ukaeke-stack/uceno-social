using System.Collections.Generic;

namespace UCENO.VirtualWorld
{
    /// <summary>
    /// Converts provider-relative facial-frame offsets into the DSP timeline of
    /// audio that has already been scheduled for playback. The audio owner must
    /// pass the exact DSP start time supplied to AudioSource.PlayScheduled; this
    /// adapter neither plays audio nor reads Unity APIs from provider threads.
    /// </summary>
    public static class AvatarSpeechDspTimeline
    {
        public const int MaxFramesPerChunk = 256;

        /// <summary>
        /// Submit one timestamped viseme/expression chunk. Offsets must be finite,
        /// non-negative and strictly increasing. Invalid chunks are rejected
        /// atomically before any frame reaches the scheduler.
        /// </summary>
        public static int SubmitChunk(
            AvatarTimestampedFaceFrameScheduler scheduler,
            IReadOnlyList<AvatarFaceFrame> frames,
            IReadOnlyList<double> frameOffsetsSeconds,
            double scheduledAudioStartDspTime,
            int generation)
        {
            if (scheduler == null || frames == null || frameOffsetsSeconds == null ||
                frames.Count == 0 || frames.Count != frameOffsetsSeconds.Count ||
                frames.Count > MaxFramesPerChunk ||
                double.IsNaN(scheduledAudioStartDspTime) ||
                double.IsInfinity(scheduledAudioStartDspTime))
                return 0;

            double previousOffset = -1d;
            for (int i = 0; i < frameOffsetsSeconds.Count; i++)
            {
                double offset = frameOffsetsSeconds[i];
                if (double.IsNaN(offset) || double.IsInfinity(offset) ||
                    offset < 0d || offset <= previousOffset)
                    return 0;

                double target = scheduledAudioStartDspTime + offset;
                if (double.IsNaN(target) || double.IsInfinity(target))
                    return 0;

                previousOffset = offset;
            }

            var targetDspTimes = new double[frameOffsetsSeconds.Count];
            for (int i = 0; i < frameOffsetsSeconds.Count; i++)
                targetDspTimes[i] = scheduledAudioStartDspTime + frameOffsetsSeconds[i];

            return scheduler.SubmitFramesAtDspTimes(frames, targetDspTimes, generation)
                ? frames.Count
                : 0;
        }
    }
}
