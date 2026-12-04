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
                if (generation != currentGeneration ||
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

        /// <summary>Cancel queued speech frames and reset the face on the next main-thread update.</summary>
        public void SubmitReset()
        {
            lock (gate)
            {
                frames.Clear();
                currentGeneration = currentGeneration == int.MaxValue ? 1 : currentGeneration + 1;
                lastAppliedDspTime = double.NegativeInfinity;
                resetPending = true;
            }
        }

        private void LateUpdate()
        {
            if (driver == null) return;

            AvatarFaceFrame dueFrame = default;
            bool hasDueFrame = false;
            bool applyReset = false;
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
            else if (hasDueFrame) driver.ApplyFrame(dueFrame);
        }
    }
}
