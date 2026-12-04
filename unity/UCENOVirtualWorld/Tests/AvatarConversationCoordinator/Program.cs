using System.Reflection;
using UCENO.VirtualWorld;
using UnityEngine;

static class Tests
{
    private static int passed;

    private static void Assert(bool condition, string message)
    {
        if (!condition) throw new Exception("ASSERTION FAILED: " + message);
    }

    private static (GameObject gameObject, AvatarConversationSessionCoordinator coordinator, AvatarTimestampedFaceFrameScheduler scheduler) Create()
    {
        var go = new GameObject();
        var scheduler = go.AddComponent<AvatarTimestampedFaceFrameScheduler>();
        var coordinator = go.AddComponent<AvatarConversationSessionCoordinator>();
        return (go, coordinator, scheduler);
    }


    private static (AvatarConversationSessionCoordinator coordinator, AvatarTimestampedFaceFrameScheduler scheduler, AvatarFacialAnimationDriver driver) CreateWithFaceDriver()
    {
        var go = new GameObject();
        var driver = go.AddComponent<AvatarFacialAnimationDriver>();
        var scheduler = go.AddComponent<AvatarTimestampedFaceFrameScheduler>();
        var coordinator = go.AddComponent<AvatarConversationSessionCoordinator>();
        return (coordinator, scheduler, driver);
    }

    private static void Tick(AvatarConversationSessionCoordinator coordinator)
    {
        typeof(AvatarConversationSessionCoordinator)
            .GetMethod("Update", BindingFlags.Instance | BindingFlags.NonPublic)!
            .Invoke(coordinator, null);
    }

    private static AvatarConversationEvent Event(string session, long sequence, AvatarConversationEventType type, string utterance = null, int generation = 0)
        => new() { SessionId = session, Sequence = sequence, Type = type, UtteranceId = utterance, FaceGeneration = generation };

    private static void Pass(string name) { passed++; Console.WriteLine("PASS " + name); }

    public static int Main()
    {
        SessionLifecycleAndDuplicateSequence();
        SessionIsolationAndInvalidTransitions();
        RejectsMalformedEventEnvelope();
        WorkerThreadIngress();
        QueueOverflowFailsClosed();
        InterruptionInvalidatesOldFaceGeneration();
        FaceFramesRequireActiveUtteranceAndGeneration();
        ResetsClearSpeakingAndListeningIndicators();
        ListeningStartedCancelsActiveUtterance();
        ProviderErrorFailsClosed();
        TeardownIsIdempotent();
        Console.WriteLine($"RESULT: {passed} deterministic coordinator tests passed.");
        return 0;
    }

    private static void SessionLifecycleAndDuplicateSequence()
    {
        var (_, c, _) = Create();
        Assert(c.OpenAcceptedSession("session-A"), "valid session should open");
        Assert(!c.OpenAcceptedSession("session-B"), "active session must not be replaced");
        Assert(c.SubmitProviderEvent(Event("session-A", 0, AvatarConversationEventType.SessionReady)), "ready event queued");
        Tick(c);
        Assert(c.State == AvatarConversationState.Listening, "ready transitions to listening");
        Assert(c.SubmitProviderEvent(Event("session-A", 1, AvatarConversationEventType.AssistantThinking)), "thinking event queued");
        Tick(c);
        Assert(c.State == AvatarConversationState.Thinking, "listening transitions to thinking");
        Assert(c.SubmitProviderEvent(Event("session-A", 2, AvatarConversationEventType.AssistantSpeechStarted, "utt-1")), "speech start queued");
        Tick(c);
        Assert(c.State == AvatarConversationState.Speaking, "thinking transitions to speaking");
        Assert(c.SubmitProviderEvent(Event("session-A", 2, AvatarConversationEventType.Interrupted)), "duplicate sequence enters ingress but is rejected during ordered application");
        Tick(c);
        Assert(c.State == AvatarConversationState.Speaking, "duplicate sequence cannot change state");
        Pass(nameof(SessionLifecycleAndDuplicateSequence));
    }

    private static void SessionIsolationAndInvalidTransitions()
    {
        var (_, c, _) = Create();
        c.OpenAcceptedSession("session-A");
        Assert(c.SubmitProviderEvent(Event("session-B", 0, AvatarConversationEventType.SessionReady)), "foreign event may enter bounded ingress");
        Assert(c.SubmitProviderEvent(Event("session-A", 1, AvatarConversationEventType.AssistantThinking)), "invalid transition event queued");
        Tick(c);
        Assert(c.State == AvatarConversationState.Connecting, "foreign and invalid transition events cannot advance state");
        Assert(c.SubmitProviderEvent(Event("session-A", 2, AvatarConversationEventType.SessionReady)), "valid ready event queued");
        Tick(c);
        Assert(c.State == AvatarConversationState.Listening, "valid active-session event still works");
        Pass(nameof(SessionIsolationAndInvalidTransitions));
    }


    private static void RejectsMalformedEventEnvelope()
    {
        var (_, c, _) = Create();
        c.OpenAcceptedSession("valid-session");
        Assert(!c.SubmitProviderEvent(Event("", 0, AvatarConversationEventType.SessionReady)), "empty session id rejected");
        Assert(!c.SubmitProviderEvent(Event(new string('x', 129), 0, AvatarConversationEventType.SessionReady)), "oversized session id rejected");
        Assert(!c.SubmitProviderEvent(Event("valid-session", -1, AvatarConversationEventType.SessionReady)), "negative sequence rejected");
        Assert(c.State == AvatarConversationState.Connecting, "malformed envelopes do not mutate state");
        Pass(nameof(RejectsMalformedEventEnvelope));
    }

    private static void WorkerThreadIngress()
    {
        var (_, c, _) = Create();
        c.OpenAcceptedSession("thread-session");
        bool accepted = false;
        var worker = new Thread(() => accepted = c.SubmitProviderEvent(Event("thread-session", 0, AvatarConversationEventType.SessionReady)));
        worker.Start();
        worker.Join();
        Assert(accepted, "worker thread can submit normalized event");
        Assert(c.State == AvatarConversationState.Connecting, "worker thread does not mutate Unity-facing state");
        Tick(c);
        Assert(c.State == AvatarConversationState.Listening, "main-thread tick applies worker event");
        Pass(nameof(WorkerThreadIngress));
    }

    private static void QueueOverflowFailsClosed()
    {
        var (_, c, _) = Create();
        c.OpenAcceptedSession("overflow-session");
        for (int i = 0; i < 128; i++)
            Assert(c.SubmitProviderEvent(Event("overflow-session", i, AvatarConversationEventType.SessionReady)), "queue accepts event within bound");
        Assert(!c.SubmitProviderEvent(Event("overflow-session", 128, AvatarConversationEventType.SessionReady)), "129th pending event rejected");
        Tick(c);
        Assert(c.State == AvatarConversationState.Faulted, "overflow faults session closed");
        Assert(c.ActiveSessionId == null, "overflow clears active session");
        Pass(nameof(QueueOverflowFailsClosed));
    }

    private static void InterruptionInvalidatesOldFaceGeneration()
    {
        var (_, c, scheduler) = Create();
        c.OpenAcceptedSession("face-session");
        c.SubmitProviderEvent(Event("face-session", 0, AvatarConversationEventType.SessionReady)); Tick(c);
        c.SubmitProviderEvent(Event("face-session", 1, AvatarConversationEventType.AssistantThinking)); Tick(c);
        c.SubmitProviderEvent(Event("face-session", 2, AvatarConversationEventType.AssistantSpeechStarted, "utt-old")); Tick(c);
        int oldGeneration = scheduler.CurrentGeneration;
        c.SubmitProviderEvent(Event("face-session", 3, AvatarConversationEventType.Interrupted)); Tick(c);
        Assert(c.State == AvatarConversationState.Interrupted, "interruption changes state");
        Assert(scheduler.CurrentGeneration != oldGeneration, "interruption increments facial generation");
        Assert(!scheduler.SubmitFrameAtDspTime(default, AudioSettings.dspTime + 1, oldGeneration), "late old-generation face frame rejected");
        Pass(nameof(InterruptionInvalidatesOldFaceGeneration));
    }


    private static void FaceFramesRequireActiveUtteranceAndGeneration()
    {
        var (_, c, scheduler) = Create();
        c.OpenAcceptedSession("frame-session");
        c.SubmitProviderEvent(Event("frame-session", 0, AvatarConversationEventType.SessionReady)); Tick(c);
        c.SubmitProviderEvent(Event("frame-session", 1, AvatarConversationEventType.AssistantThinking)); Tick(c);
        c.SubmitProviderEvent(Event("frame-session", 2, AvatarConversationEventType.AssistantSpeechStarted, "utt-current")); Tick(c);
        int generation = scheduler.CurrentGeneration;
        var valid = Event("frame-session", 3, AvatarConversationEventType.FaceFrame, "utt-current", generation);
        valid.TargetDspTime = AudioSettings.dspTime + 0.25;
        Assert(c.SubmitProviderEvent(valid), "valid face frame queued");
        Tick(c);
        Assert(scheduler.BufferedFrameCount == 1, "active utterance frame accepted by scheduler");
        var wrongUtterance = Event("frame-session", 4, AvatarConversationEventType.FaceFrame, "utt-stale", generation);
        wrongUtterance.TargetDspTime = AudioSettings.dspTime + 0.5;
        c.SubmitProviderEvent(wrongUtterance); Tick(c);
        Assert(scheduler.BufferedFrameCount == 1, "stale utterance frame rejected");
        var wrongGeneration = Event("frame-session", 5, AvatarConversationEventType.FaceFrame, "utt-current", generation - 1);
        wrongGeneration.TargetDspTime = AudioSettings.dspTime + 0.75;
        c.SubmitProviderEvent(wrongGeneration); Tick(c);
        Assert(scheduler.BufferedFrameCount == 1, "stale generation frame rejected");
        Pass(nameof(FaceFramesRequireActiveUtteranceAndGeneration));
    }



    private static void ResetsClearSpeakingAndListeningIndicators()
    {
        var (c, _, driver) = CreateWithFaceDriver();
        c.OpenAcceptedSession("indicator-session");
        c.SubmitProviderEvent(Event("indicator-session", 0, AvatarConversationEventType.SessionReady)); Tick(c);
        Assert(driver.Listening && !driver.Speaking, "ready session shows listening only");
        c.SubmitProviderEvent(Event("indicator-session", 1, AvatarConversationEventType.AssistantThinking)); Tick(c);
        Assert(!driver.Listening && !driver.Speaking, "thinking clears listening and speaking");
        c.SubmitProviderEvent(Event("indicator-session", 2, AvatarConversationEventType.AssistantSpeechStarted, "utt-1")); Tick(c);
        Assert(driver.Speaking && !driver.Listening, "assistant speech shows speaking only");
        c.SubmitProviderEvent(Event("indicator-session", 3, AvatarConversationEventType.AssistantSpeechEnded, "utt-1")); Tick(c);
        Assert(!driver.Speaking && driver.Listening, "speech end returns to listening");
        c.SubmitProviderEvent(Event("indicator-session", 4, AvatarConversationEventType.AssistantThinking)); Tick(c);
        c.SubmitProviderEvent(Event("indicator-session", 5, AvatarConversationEventType.AssistantSpeechStarted, "utt-2")); Tick(c);
        c.SubmitProviderEvent(Event("indicator-session", 6, AvatarConversationEventType.Interrupted)); Tick(c);
        Assert(!driver.Speaking && !driver.Listening, "interruption clears both activity indicators");
        c.CloseSession();
        Assert(!driver.Speaking && !driver.Listening, "teardown clears both activity indicators");
        Pass(nameof(ResetsClearSpeakingAndListeningIndicators));
    }


    private static void ListeningStartedCancelsActiveUtterance()
    {
        var (c, scheduler, driver) = CreateWithFaceDriver();
        c.OpenAcceptedSession("barge-in-session");
        c.SubmitProviderEvent(Event("barge-in-session", 0, AvatarConversationEventType.SessionReady)); Tick(c);
        c.SubmitProviderEvent(Event("barge-in-session", 1, AvatarConversationEventType.AssistantThinking)); Tick(c);
        c.SubmitProviderEvent(Event("barge-in-session", 2, AvatarConversationEventType.AssistantSpeechStarted, "utt-active")); Tick(c);
        int oldGeneration = scheduler.CurrentGeneration;
        Assert(driver.Speaking, "assistant is speaking before listening resumes");
        c.SubmitProviderEvent(Event("barge-in-session", 3, AvatarConversationEventType.ListeningStarted)); Tick(c);
        Assert(c.State == AvatarConversationState.Listening, "listening-start event returns session to listening");
        Assert(!driver.Speaking && driver.Listening, "barge-in clears speaking and restores listening indicator");
        Assert(scheduler.CurrentGeneration != oldGeneration, "listening resume invalidates old face generation");
        var lateFrame = Event("barge-in-session", 4, AvatarConversationEventType.FaceFrame, "utt-active", oldGeneration);
        lateFrame.TargetDspTime = AudioSettings.dspTime + 1;
        c.SubmitProviderEvent(lateFrame); Tick(c);
        Assert(scheduler.BufferedFrameCount == 0, "late frame from interrupted utterance is ignored");
        Pass(nameof(ListeningStartedCancelsActiveUtterance));
    }

    private static void ProviderErrorFailsClosed()
    {
        var (_, c, scheduler) = Create();
        c.OpenAcceptedSession("error-session");
        c.SubmitProviderEvent(Event("error-session", 0, AvatarConversationEventType.SessionReady)); Tick(c);
        c.SubmitProviderEvent(Event("error-session", 1, AvatarConversationEventType.ProviderError)); Tick(c);
        Assert(c.State == AvatarConversationState.Faulted, "provider error faults session");
        Assert(c.ActiveSessionId == null, "provider error clears active session");
        int generation = scheduler.CurrentGeneration;
        c.CloseSession();
        Assert(scheduler.CurrentGeneration == generation, "closing an already faulted session is idempotent");
        Pass(nameof(ProviderErrorFailsClosed));
    }

    private static void TeardownIsIdempotent()
    {
        var (_, c, scheduler) = Create();
        c.OpenAcceptedSession("close-session");
        c.CloseSession();
        int generationAfterFirstClose = scheduler.CurrentGeneration;
        c.CloseSession();
        Assert(c.State == AvatarConversationState.Closed, "closed state remains stable");
        Assert(c.ActiveSessionId == null, "closed session identity cleared");
        Assert(scheduler.CurrentGeneration == generationAfterFirstClose, "second close performs no duplicate reset side effects");
        Assert(c.SubmitProviderEvent(Event("close-session", 0, AvatarConversationEventType.SessionReady)), "late callback can reach ingress but is discarded at application");
        Tick(c);
        Assert(c.State == AvatarConversationState.Closed, "late callback cannot revive a closed session");
        Pass(nameof(TeardownIsIdempotent));
    }
}
