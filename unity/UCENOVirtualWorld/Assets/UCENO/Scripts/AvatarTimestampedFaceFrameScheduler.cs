using System.Collections.Generic;
using UnityEngine;

namespace UCENO.VirtualWorld
{
    /// <summary>
    /// Schedules provider-produced facial frames against Unity's audio DSP clock.
    /// SubmitFrameAtDspTime may be called from a network/audio worker thread.
    /// Frames are applied only on Unity's main thread and only when their target
    /// playback time is due. The bounded queue is ordered by DSP timestamp.
    /// </summary>
    [DisallowMultipleComponent]
    [DefaultExecutionOrder(100)]
    public sealed class AvatarTimestampedFaceFrameScheduler : MonoBehaviour
    {
        private const int MaxBufferedFrames = 256;

        private struct ScheduledFrame
        {
            public double dspTime;
            public AvatarFaceFrame frame;
        }

        private readonly object gate = new object();
        private readonly List<ScheduledFrame> frames = new List<ScheduledFrame>(MaxBufferedFrames);
        private readonly List<AvatarVisemeKeyframe> visemeTimeline = new List<AvatarVisemeKeyframe>(AvatarVisemeCoarticulation.MaxKeyframes);
        private bool coarticulationActive;
        private double coarticulationTransitionSeconds;
        private double visemeTimelineEndDspTime;
        private AvatarFacialAnimationDriver driver;
        private bool resetPending;
        private double lastAppliedDspTime = double.NegativeInfinity;
        private double latestObservedDspTime = double.NegativeInfinity;
        private int currentGeneration;

        /// <summary>Generation token for the currently active utterance. Capture once when it starts.</summary>
        public int CurrentGeneration
        {
            get { lock (gate) return currentGeneration; }
        }

        public int BufferedFrameCount
        {
            get { lock (gate) return frames.Count; }
        }

        public int BufferedVisemeKeyframeCount
        {
            get { lock (gate) return visemeTimeline.Count; }
        }

        private void Awake()
        {
            driver = GetComponent<AvatarFacialAnimationDriver>();
            if (driver == null)
                driver = GetComponentInChildren<AvatarFacialAnimationDriver>(true);
        }

        /// <summary>
        /// Queue a frame for its audio playback time in AudioSettings.dspTime units.
        /// Returns false for invalid, already-expired, or over-capacity frames.
        /// Submit timestamps from the same DSP clock used by the playing audio.
        /// </summary>
        public bool SubmitFrameAtDspTime(AvatarFaceFrame frame, double targetDspTime, int generation)
        {
            if (double.IsNaN(targetDspTime) || double.IsInfinity(targetDspTime))
                return false;

            lock (gate)
            {
                if (coarticulationActive || generation != currentGeneration ||
                    targetDspTime <= lastAppliedDspTime || targetDspTime <= latestObservedDspTime)
                    return false;

                int low = 0;
                int high = frames.Count;
                while (low < high)
                {
                    int middle = low + ((high - low) / 2);
                    if (frames[middle].dspTime <= targetDspTime) low = middle + 1;
                    else high = middle;
                }

                if (frames.Count >= MaxBufferedFrames)
                {
                    if (low >= frames.Count) return false;
                    frames.RemoveAt(frames.Count - 1);
                }

                frames.Insert(low, new ScheduledFrame { dspTime = targetDspTime, frame = frame });
                return true;
            }
        }

        /// <summary>
        /// Atomically enqueue a strictly time-ordered speech chunk. If any frame is
        /// stale, belongs to another generation, or would be evicted by capacity
        /// trimming, no frame from the chunk is committed.
        /// </summary>
        public bool SubmitFramesAtDspTimes(
            IReadOnlyList<AvatarFaceFrame> newFrames,
            IReadOnlyList<double> targetDspTimes,
            int generation)
        {
            if (newFrames == null || targetDspTimes == null ||
                newFrames.Count == 0 || newFrames.Count != targetDspTimes.Count ||
                newFrames.Count > MaxBufferedFrames)
                return false;

            lock (gate)
            {
                if (coarticulationActive || generation != currentGeneration)
                    return false;

                double previous = double.NegativeInfinity;
                for (int i = 0; i < targetDspTimes.Count; i++)
                {
                    double target = targetDspTimes[i];
                    if (double.IsNaN(target) || double.IsInfinity(target) ||
                        target <= latestObservedDspTime || target <= lastAppliedDspTime ||
                        target <= previous)
                        return false;
                    previous = target;
                }

                var merged = new List<BatchFrame>(frames.Count + newFrames.Count);
                int existingIndex = 0;
                int incomingIndex = 0;
                while (existingIndex < frames.Count || incomingIndex < newFrames.Count)
                {
                    if (incomingIndex >= newFrames.Count ||
                        (existingIndex < frames.Count &&
                         frames[existingIndex].dspTime <= targetDspTimes[incomingIndex]))
                    {
                        merged.Add(new BatchFrame { scheduled = frames[existingIndex++] });
                    }
                    else
                    {
                        merged.Add(new BatchFrame
                        {
                            scheduled = new ScheduledFrame
                            {
                                dspTime = targetDspTimes[incomingIndex],
                                frame = newFrames[incomingIndex]
                            },
                            incoming = true
                        });
                        incomingIndex++;
                    }
                }

                while (merged.Count > MaxBufferedFrames)
                {
                    if (merged[merged.Count - 1].incoming)
                        return false;
                    merged.RemoveAt(merged.Count - 1);
                }

                frames.Clear();
                for (int i = 0; i < merged.Count; i++)
                    frames.Add(merged[i].scheduled);
                return true;
            }
        }

        /// <summary>
        /// Atomically replaces discrete viseme frames with one bounded DSP-timed
        /// coarticulation timeline. The timeline is validated once on submission;
        /// legacy frame submissions are rejected until reset or timeline completion.
        /// </summary>
        public bool SubmitVisemeTimeline(
            IReadOnlyList<AvatarVisemeKeyframe> keyframes,
            double transitionSeconds,
            double endDspTime,
            int generation)
        {
            if (keyframes == null || keyframes.Count == 0 ||
                keyframes.Count > AvatarVisemeCoarticulation.MaxKeyframes ||
                double.IsNaN(endDspTime) || double.IsInfinity(endDspTime) ||
                double.IsNaN(transitionSeconds) || double.IsInfinity(transitionSeconds) ||
                transitionSeconds < 0d)
                return false;

            // Snapshot caller-owned input once so validation and scheduling operate
            // on the same immutable submission, even if the provider reuses its buffer.
            var snapshot = new AvatarVisemeKeyframe[keyframes.Count];
            for (int i = 0; i < keyframes.Count; i++) snapshot[i] = keyframes[i];

            AvatarVisemeBlend validation;
            if (endDspTime <= snapshot[snapshot.Length - 1].DspTime ||
                !AvatarVisemeCoarticulation.TryEvaluate(
                    snapshot, snapshot[0].DspTime, transitionSeconds, out validation))
                return false;

            lock (gate)
            {
                if (generation != currentGeneration ||
                    snapshot[0].DspTime <= latestObservedDspTime ||
                    snapshot[0].DspTime <= lastAppliedDspTime ||
                    endDspTime <= latestObservedDspTime || endDspTime <= lastAppliedDspTime)
                    return false;

                if (coarticulationActive)
                {
                    // Audio is delivered in multiple packets. Replacing this timeline
                    // for every packet discards the still-pending mouth shapes from the
                    // previous packet. Append only strictly later keyframes and keep
                    // one transition policy for the continuous utterance.
                    if (System.Math.Abs(transitionSeconds - coarticulationTransitionSeconds) > 0.000001d ||
                        visemeTimeline.Count == 0 ||
                        snapshot[0].DspTime <= visemeTimeline[visemeTimeline.Count - 1].DspTime ||
                        visemeTimeline.Count + snapshot.Length > AvatarVisemeCoarticulation.MaxKeyframes ||
                        endDspTime <= visemeTimelineEndDspTime)
                        return false;

                    for (int i = 0; i < snapshot.Length; i++)
                    {
                        if (snapshot[i].DspTime <= latestObservedDspTime ||
                            snapshot[i].DspTime <= lastAppliedDspTime ||
                            (i > 0 && snapshot[i].DspTime <= snapshot[i - 1].DspTime))
                            return false;
                    }

                    for (int i = 0; i < snapshot.Length; i++)
                        visemeTimeline.Add(snapshot[i]);
                    visemeTimelineEndDspTime = endDspTime;
                    return true;
                }

                visemeTimeline.Clear();
                for (int i = 0; i < snapshot.Length; i++)
                {
                    if (snapshot[i].DspTime <= latestObservedDspTime ||
                        snapshot[i].DspTime <= lastAppliedDspTime)
                    {
                        visemeTimeline.Clear();
                        return false;
                    }
                    visemeTimeline.Add(snapshot[i]);
                }

                frames.Clear();
                coarticulationTransitionSeconds = transitionSeconds;
                visemeTimelineEndDspTime = endDspTime;
                coarticulationActive = true;
                return true;
            }
        }

        private struct BatchFrame
        {
            public ScheduledFrame scheduled;
            public bool incoming;
        }

        // Unity invokes this when the audio configuration changes. The DSP clock can
        // restart with the device graph, so invalidate all timestamps from the old epoch.
        private void OnAudioConfigurationChanged(bool deviceWasChanged)
        {
            SubmitReset();
        }

        /// <summary>Cancel queued speech frames and reset the face on the next main-thread update.</summary>
        public void SubmitReset()
        {
            lock (gate)
            {
                frames.Clear();
                visemeTimeline.Clear();
                coarticulationActive = false;
                currentGeneration = currentGeneration == int.MaxValue ? 1 : currentGeneration + 1;
                lastAppliedDspTime = double.NegativeInfinity;
                // Unity may restart its audio system (for example after an output-device
                // reconfiguration), which can reset dspTime. A new face generation must
                // not inherit the previous clock epoch's high-water mark.
                latestObservedDspTime = double.NegativeInfinity;
                resetPending = true;
            }
        }

        private void LateUpdate()
        {
            if (driver == null) return;

            AvatarFaceFrame dueFrame = default;
            bool hasDueFrame = false;
            bool applyReset = false;
            bool applyVisemeBlend = false;
            AvatarVisemeBlend visemeBlend = default;
            double now = AudioSettings.dspTime;

            lock (gate)
            {
                latestObservedDspTime = System.Math.Max(latestObservedDspTime, now);
                if (resetPending)
                {
                    applyReset = true;
                    resetPending = false;
                    lastAppliedDspTime = double.NegativeInfinity;
                }
                else if (coarticulationActive)
                {
                    if (now >= visemeTimelineEndDspTime)
                    {
                        coarticulationActive = false;
                        visemeTimeline.Clear();
                        visemeBlend = new AvatarVisemeBlend
                        {
                            FirstViseme = AvatarViseme.Silence,
                            FirstWeight = 0f,
                            SecondViseme = AvatarViseme.Silence,
                            SecondWeight = 0f
                        };
                    }
                    else
                    {
                        AvatarVisemeCoarticulation.TryEvaluate(
                            visemeTimeline, now, coarticulationTransitionSeconds, out visemeBlend);
                    }
                    applyVisemeBlend = true;
                }
                else
                {
                    while (frames.Count > 0 && frames[0].dspTime <= now)
                    {
                        dueFrame = frames[0].frame;
                        lastAppliedDspTime = frames[0].dspTime;
                        frames.RemoveAt(0);
                        hasDueFrame = true;
                    }
                }
            }

            if (applyReset) driver.ResetFrame();
            else if (applyVisemeBlend) driver.SetVisemeBlend(visemeBlend);
            else if (hasDueFrame) driver.ApplyFrame(dueFrame);
        }
    }
}
