using UnityEngine;

namespace UCENO.VirtualWorld
{
    /// <summary>
    /// Thread-safe handoff from asynchronous speech/conversation providers to Unity.
    /// Providers call SubmitFrame/SubmitReset from any thread; blendshape work is
    /// applied on Unity's main thread before AvatarFacialAnimationDriver.LateUpdate.
    /// The mailbox intentionally keeps only the newest frame per rendered frame.
    /// </summary>
    [DisallowMultipleComponent]
    [DefaultExecutionOrder(100)]
    public sealed class AvatarFaceFrameMailbox : MonoBehaviour
    {
        private readonly object gate = new object();
        private AvatarFaceFrame pendingFrame;
        private bool hasPendingFrame;
        private bool resetPending;
        private AvatarFacialAnimationDriver driver;

        private void Awake()
        {
            driver = GetComponent<AvatarFacialAnimationDriver>();
            if (driver == null)
                driver = GetComponentInChildren<AvatarFacialAnimationDriver>(true);
        }

        /// <summary>
        /// Submit the latest face state from a provider callback. Safe from worker threads.
        /// Intermediate frames may be coalesced; use timestamped audio/viseme scheduling
        /// when exact phoneme timing is required.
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

        /// <summary>Schedule a main-thread reset after interruption or disconnect.</summary>
        public void SubmitReset()
        {
            lock (gate)
            {
                hasPendingFrame = false;
                resetPending = true;
            }
        }

        private void LateUpdate()
        {
            if (driver == null) return;

            AvatarFaceFrame frame = default;
            bool applyFrame;
            bool applyReset;
            lock (gate)
            {
                applyFrame = hasPendingFrame;
                applyReset = resetPending;
                if (applyFrame) frame = pendingFrame;
                hasPendingFrame = false;
                resetPending = false;
            }

            if (applyReset) driver.ResetFrame();
            else if (applyFrame) driver.ApplyFrame(frame);
        }
    }
}
