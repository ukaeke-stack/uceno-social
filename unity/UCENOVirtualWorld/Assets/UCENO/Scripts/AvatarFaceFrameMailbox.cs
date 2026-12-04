using UnityEngine;

namespace UCENO.VirtualWorld
{
    /// <summary>
    /// Thread-safe latest-frame handoff for providers that do not need phoneme-accurate
    /// DSP scheduling. Generation-aware submissions prevent callbacks from an interrupted
    /// utterance from overwriting a newer utterance or a pending reset.
    /// </summary>
    [DisallowMultipleComponent]
    [DefaultExecutionOrder(100)]
    public sealed class AvatarFaceFrameMailbox : MonoBehaviour
    {
        private readonly object gate = new object();
        private AvatarFaceFrame pendingFrame;
        private bool hasPendingFrame;
        private bool resetPending;
        private int generation = 1;
        private AvatarFacialAnimationDriver driver;

        /// <summary>Current utterance generation. Capture before starting provider work.</summary>
        public int CurrentGeneration
        {
            get { lock (gate) return generation; }
        }

        private void Awake()
        {
            driver = GetComponent<AvatarFacialAnimationDriver>();
            if (driver == null)
                driver = GetComponentInChildren<AvatarFacialAnimationDriver>(true);
        }

        /// <summary>
        /// Compatibility submission for simple producers. Prefer the generation overload
        /// whenever callbacks can outlive an utterance, cancellation, or reconnect.
        /// </summary>
        public void SubmitFrame(AvatarFaceFrame frame)
        {
            lock (gate)
            {
                pendingFrame = frame;
                hasPendingFrame = true;
                resetPending = false;
            }
        }

        /// <summary>
        /// Submit only if the frame belongs to the currently active utterance.
        /// Returns false for stale callbacks that arrived after interruption/reset.
        /// Safe from worker threads.
        /// </summary>
        public bool SubmitFrame(AvatarFaceFrame frame, int frameGeneration)
        {
            lock (gate)
            {
                if (frameGeneration != generation || resetPending)
                    return false;

                pendingFrame = frame;
                hasPendingFrame = true;
                return true;
            }
        }

        /// <summary>
        /// Invalidate all callbacks from the previous utterance and queue a main-thread
        /// facial reset. Capture the returned generation for the next utterance.
        /// </summary>
        public int InvalidateUtterance()
        {
            lock (gate)
            {
                hasPendingFrame = false;
                pendingFrame = default;
                generation = generation == int.MaxValue ? 1 : generation + 1;
                resetPending = true;
                return generation;
            }
        }

        /// <summary>Schedule reset and invalidate outstanding provider callbacks.</summary>
        public void SubmitReset()
        {
            InvalidateUtterance();
        }

        private void LateUpdate()
        {
            if (driver == null) return;

            AvatarFaceFrame frame = default;
            bool applyFrame;
            bool applyReset;
            lock (gate)
            {
                applyReset = resetPending;
                applyFrame = hasPendingFrame && !applyReset;
                if (applyFrame) frame = pendingFrame;
                hasPendingFrame = false;
                resetPending = false;
            }

            if (applyReset) driver.ResetFrame();
            else if (applyFrame) driver.ApplyFrame(frame);
        }
    }
}
