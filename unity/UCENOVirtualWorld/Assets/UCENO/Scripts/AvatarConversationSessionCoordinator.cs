using System;
using System.Collections.Generic;
using UnityEngine;

namespace UCENO.VirtualWorld
{
    public enum AvatarConversationState
    {
        Idle,
        Connecting,
        Listening,
        Thinking,
        Speaking,
        Interrupted,
        Faulted,
        Closed
    }

    public enum AvatarConversationEventType
    {
        SessionReady,
        ListeningStarted,
        UserSpeechStarted,
        AssistantThinking,
        AssistantSpeechStarted,
        FaceFrame,
        AssistantSpeechEnded,
        Interrupted,
        ProviderError,
        SessionEnded
    }

    /// <summary>
    /// Immutable, provider-neutral event envelope. Do not put raw audio, credentials,
    /// or retained transcript content in this transport object.
    /// </summary>
    public struct AvatarConversationEvent
    {
        public string SessionId;
        public long Sequence;
        public AvatarConversationEventType Type;
        public string UtteranceId;
        public double TargetDspTime;
        public int FaceGeneration;
        public AvatarFaceFrame FaceFrame;
    }

    /// <summary>
    /// Main-thread conversation lifecycle coordinator. Provider callbacks may submit
    /// events from worker threads; all Unity component access is deferred to Update.
    /// This component does not authenticate users, grant consent, call an AI provider,
    /// capture microphone audio, or execute world/business actions.
    /// </summary>
    [DisallowMultipleComponent]
    public sealed class AvatarConversationSessionCoordinator : MonoBehaviour
    {
        private const int MaxPendingEvents = 128;

        [SerializeField] private AvatarFacialAnimationDriver facialDriver;
        [SerializeField] private AvatarTimestampedFaceFrameScheduler faceScheduler;

        private readonly object queueGate = new object();
        private readonly Queue<AvatarConversationEvent> pendingEvents =
            new Queue<AvatarConversationEvent>(MaxPendingEvents);

        private string activeSessionId;
        private string activeUtteranceId;
        private long lastAppliedSequence = -1;
        private int activeFaceGeneration;
        private bool queueOverflowed;

        public AvatarConversationState State { get; private set; } = AvatarConversationState.Idle;
        public string ActiveSessionId => activeSessionId;
        public int ActiveFaceGeneration => activeFaceGeneration;

        public event Action<AvatarConversationState> StateChanged;

        private void Awake()
        {
            if (facialDriver == null) facialDriver = GetComponent<AvatarFacialAnimationDriver>();
            if (faceScheduler == null) faceScheduler = GetComponent<AvatarTimestampedFaceFrameScheduler>();
        }

        /// <summary>
        /// Opens a local session after the trusted gateway has accepted the user's
        /// authenticated, consented conversation request. This method is not an
        /// authorization boundary; callers must never use it to bypass server checks.
        /// </summary>
        public bool OpenAcceptedSession(string sessionId)
        {
            if (string.IsNullOrWhiteSpace(sessionId) || sessionId.Length > 128 ||
                State == AvatarConversationState.Connecting ||
                State == AvatarConversationState.Listening ||
                State == AvatarConversationState.Thinking ||
                State == AvatarConversationState.Speaking)
                return false;

            ClearPendingEvents();
            activeSessionId = sessionId;
            activeUtteranceId = null;
            lastAppliedSequence = -1;
            activeFaceGeneration = faceScheduler != null ? faceScheduler.CurrentGeneration : 0;
            SetState(AvatarConversationState.Connecting);
            ResetFace();
            return true;
        }

        /// <summary>
        /// Thread-safe bounded ingress for normalized provider events. It performs no
        /// Unity API calls. Queue overflow is treated as a session fault, never silent loss.
        /// </summary>
        public bool SubmitProviderEvent(AvatarConversationEvent conversationEvent)
        {
            if (string.IsNullOrWhiteSpace(conversationEvent.SessionId) ||
                conversationEvent.SessionId.Length > 128 ||
                conversationEvent.Sequence < 0)
                return false;

            lock (queueGate)
            {
                if (pendingEvents.Count >= MaxPendingEvents)
                {
                    queueOverflowed = true;
                    return false;
                }

                pendingEvents.Enqueue(conversationEvent);
                return true;
            }
        }

        private void Update()
        {
            bool overflowed;
            lock (queueGate)
            {
                overflowed = queueOverflowed;
                queueOverflowed = false;
            }

            if (overflowed)
            {
                FailClosed();
                return;
            }

            while (true)
            {
                AvatarConversationEvent next;
                lock (queueGate)
                {
                    if (pendingEvents.Count == 0) break;
                    next = pendingEvents.Dequeue();
                }

                if (!ApplyEvent(next)) continue;
                if (State == AvatarConversationState.Closed ||
                    State == AvatarConversationState.Faulted) break;
            }
        }

        private bool ApplyEvent(AvatarConversationEvent item)
        {
            if (string.IsNullOrEmpty(activeSessionId) ||
                !string.Equals(item.SessionId, activeSessionId, StringComparison.Ordinal) ||
                item.Sequence <= lastAppliedSequence ||
                State == AvatarConversationState.Closed ||
                State == AvatarConversationState.Faulted)
                return false;

            // Sequence advances only for events belonging to this active session.
            lastAppliedSequence = item.Sequence;

            switch (item.Type)
            {
                case AvatarConversationEventType.SessionReady:
                    if (State != AvatarConversationState.Connecting) return false;
                    SetState(AvatarConversationState.Listening);
                    SetListening(true);
                    return true;

                case AvatarConversationEventType.ListeningStarted:
                    if (!CanTransitionFromActive()) return false;
                    activeUtteranceId = null;
                    ResetFace();
                    SetState(AvatarConversationState.Listening);
                    SetListening(true);
                    return true;

                case AvatarConversationEventType.UserSpeechStarted:
                    if (State != AvatarConversationState.Listening) return false;
                    SetListening(true);
                    return true;

                case AvatarConversationEventType.AssistantThinking:
                    if (State != AvatarConversationState.Listening &&
                        State != AvatarConversationState.Interrupted) return false;
                    SetState(AvatarConversationState.Thinking);
                    SetListening(false);
                    return true;

                case AvatarConversationEventType.AssistantSpeechStarted:
                    if (State != AvatarConversationState.Thinking ||
                        string.IsNullOrWhiteSpace(item.UtteranceId) ||
                        item.UtteranceId.Length > 128) return false;
                    activeUtteranceId = item.UtteranceId;
                    activeFaceGeneration = faceScheduler != null ? faceScheduler.CurrentGeneration : 0;
                    SetState(AvatarConversationState.Speaking);
                    SetSpeaking(true);
                    return true;

                case AvatarConversationEventType.FaceFrame:
                    if (State != AvatarConversationState.Speaking ||
                        !string.Equals(item.UtteranceId, activeUtteranceId, StringComparison.Ordinal) ||
                        item.FaceGeneration != activeFaceGeneration ||
                        faceScheduler == null) return false;
                    return faceScheduler.SubmitFrameAtDspTime(
                        item.FaceFrame, item.TargetDspTime, item.FaceGeneration);

                case AvatarConversationEventType.AssistantSpeechEnded:
                    if (State != AvatarConversationState.Speaking ||
                        !string.Equals(item.UtteranceId, activeUtteranceId, StringComparison.Ordinal))
                        return false;
                    activeUtteranceId = null;
                    ResetFace();
                    SetState(AvatarConversationState.Listening);
                    SetListening(true);
                    return true;

                case AvatarConversationEventType.Interrupted:
                    if (State != AvatarConversationState.Speaking &&
                        State != AvatarConversationState.Thinking) return false;
                    activeUtteranceId = null;
                    ResetFace();
                    SetState(AvatarConversationState.Interrupted);
                    return true;

                case AvatarConversationEventType.ProviderError:
                    FailClosed();
                    return true;

                case AvatarConversationEventType.SessionEnded:
                    CloseSession();
                    return true;

                default:
                    return false;
            }
        }

        private bool CanTransitionFromActive()
        {
            return State == AvatarConversationState.Speaking ||
                   State == AvatarConversationState.Thinking ||
                   State == AvatarConversationState.Interrupted ||
                   State == AvatarConversationState.Listening;
        }

        public void CloseSession()
        {
            if (State == AvatarConversationState.Closed ||
                (activeSessionId == null && State == AvatarConversationState.Faulted))
                return;

            ClearPendingEvents();
            activeUtteranceId = null;
            activeSessionId = null;
            ResetFace();
            SetState(AvatarConversationState.Closed);
        }

        private void FailClosed()
        {
            ClearPendingEvents();
            activeUtteranceId = null;
            activeSessionId = null;
            ResetFace();
            SetState(AvatarConversationState.Faulted);
        }

        private void ResetFace()
        {
            SetSpeaking(false);
            SetListening(false);

            if (faceScheduler != null)
            {
                faceScheduler.SubmitReset();
                activeFaceGeneration = faceScheduler.CurrentGeneration;
            }
            else if (facialDriver != null)
            {
                facialDriver.ResetFrame();
            }
        }

        private void SetListening(bool value)
        {
            if (facialDriver != null) facialDriver.SetListening(value);
        }

        private void SetSpeaking(bool value)
        {
            if (facialDriver != null) facialDriver.SetSpeaking(value);
        }

        private void SetState(AvatarConversationState next)
        {
            if (State == next) return;
            State = next;
            StateChanged?.Invoke(next);
        }

        private void ClearPendingEvents()
        {
            lock (queueGate)
            {
                pendingEvents.Clear();
                queueOverflowed = false;
            }
        }

        private void OnDisable()
        {
            if (State != AvatarConversationState.Closed &&
                State != AvatarConversationState.Idle)
                CloseSession();
        }
    }
}