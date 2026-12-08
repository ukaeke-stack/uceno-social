using System.Collections.Generic;

namespace UCENO.VirtualWorld
{
    /// <summary>Provider-relative phoneme cue offset from scheduled audio start.</summary>
    public struct AvatarSpeechVisemeCue
    {
        public double OffsetSeconds;
        public AvatarViseme Viseme;
        public float Weight;

        public AvatarSpeechVisemeCue(double offsetSeconds, AvatarViseme viseme, float weight)
        {
            OffsetSeconds = offsetSeconds;
            Viseme = viseme;
            Weight = weight;
        }
    }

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
        /// <summary>
        /// Convert provider-relative phoneme cues to the exact DSP clock used by
        /// AudioSource.PlayScheduled, then submit one bounded coarticulation timeline.
        /// audioDurationSeconds must extend beyond the final phoneme cue.
        /// </summary>
        public static int SubmitVisemeChunk(
            AvatarTimestampedFaceFrameScheduler scheduler,
            IReadOnlyList<AvatarSpeechVisemeCue> cues,
            double scheduledAudioStartDspTime,
            double audioDurationSeconds,
            double transitionSeconds,
            int generation)
        {
            if (scheduler == null || cues == null || cues.Count == 0 ||
                cues.Count > MaxFramesPerChunk ||
                double.IsNaN(scheduledAudioStartDspTime) || double.IsInfinity(scheduledAudioStartDspTime) ||
                double.IsNaN(audioDurationSeconds) || double.IsInfinity(audioDurationSeconds) ||
                audioDurationSeconds <= 0d ||
                double.IsNaN(transitionSeconds) || double.IsInfinity(transitionSeconds) || transitionSeconds < 0d)
                return 0;

            var keyframes = new AvatarVisemeKeyframe[cues.Count];
            double previousOffset = -1d;
            for (int i = 0; i < cues.Count; i++)
            {
                AvatarSpeechVisemeCue cue = cues[i];
                if (double.IsNaN(cue.OffsetSeconds) || double.IsInfinity(cue.OffsetSeconds) ||
                    cue.OffsetSeconds < 0d || cue.OffsetSeconds <= previousOffset ||
                    !System.Enum.IsDefined(typeof(AvatarViseme), cue.Viseme) ||
                    float.IsNaN(cue.Weight) || float.IsInfinity(cue.Weight) ||
                    cue.Weight < 0f || cue.Weight > 1f)
                    return 0;

                double dspTime = scheduledAudioStartDspTime + cue.OffsetSeconds;
                if (double.IsNaN(dspTime) || double.IsInfinity(dspTime)) return 0;
                keyframes[i] = new AvatarVisemeKeyframe(dspTime, cue.Viseme, cue.Weight);
                previousOffset = cue.OffsetSeconds;
            }

            double endDspTime = scheduledAudioStartDspTime + audioDurationSeconds;
            if (double.IsNaN(endDspTime) || double.IsInfinity(endDspTime) ||
                endDspTime <= keyframes[keyframes.Length - 1].DspTime)
                return 0;

            return scheduler.SubmitVisemeTimeline(keyframes, transitionSeconds, endDspTime, generation)
                ? cues.Count
                : 0;
        }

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
