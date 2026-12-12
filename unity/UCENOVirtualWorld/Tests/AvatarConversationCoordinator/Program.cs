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

    private static void TickScheduler(AvatarTimestampedFaceFrameScheduler scheduler)
    {
        typeof(AvatarTimestampedFaceFrameScheduler)
            .GetMethod("LateUpdate", BindingFlags.Instance | BindingFlags.NonPublic)!
            .Invoke(scheduler, null);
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
        FaceFramesRejectGenerationChangesDuringAnActiveUtterance();
        ResetsClearSpeakingAndListeningIndicators();
        ListeningStartedCancelsActiveUtterance();
        ProviderErrorFailsClosed();
        TeardownIsIdempotent();
        SchedulerRejectsInvalidAndExpiredTimestamps();
        SchedulerAppliesFramesInDspOrder();
        SchedulerResetAcceptsNewDspClockEpoch();
        SchedulerResetDiscardsQueuedFrames();
        SchedulerCapacityIsBounded();
        SchedulerCapacityPreservesEarlierFrames();
        SpeechTimelineMapsOffsetsToScheduledAudioClock();
        SpeechTimelineMapsVisemeCuesToCoarticulationScheduler();
        SpeechTimelineRejectsMalformedVisemeCuesAtomically();
        SpeechTimelineRejectsMalformedChunksAtomically();
        SpeechTimelineCapacityRejectionIsAtomic();
        VisemeCoarticulationUsesAudioDspTime();
        VisemeCoarticulationRemainsSilentBeforeScheduledStart();
        ZeroWindowCoarticulationSwitchesAtBoundary();
        VisemeCoarticulationRejectsMalformedTimelines();
        VisemeCoarticulationRejectsOversizedTimelines();
        SchedulerAppliesCoarticulatedTimelineOnDspClock();
        SchedulerResetInvalidatesCoarticulatedTimeline();
        SchedulerSnapshotsSubmittedVisemeTimeline();
        CoarticulatedTimelineOwnsVisemeSubmissionExclusively();
        SchedulerAppendsContinuousSpeechChunks();
        SchedulerTimelineCapacityRejectsAppendAtomically();
        AudioPacketValidationAndPayloadIsolation();
        AudioPacketQueueEnforcesPacketAndByteBounds();
        AudioPacketQueueTracksGapsAndRejectsReplay();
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



    private static void FaceFramesRejectGenerationChangesDuringAnActiveUtterance()
    {
        var (_, c, scheduler) = Create();
        c.OpenAcceptedSession("generation-drift-session");
        c.SubmitProviderEvent(Event("generation-drift-session", 0, AvatarConversationEventType.SessionReady)); Tick(c);
        c.SubmitProviderEvent(Event("generation-drift-session", 1, AvatarConversationEventType.AssistantThinking)); Tick(c);
        c.SubmitProviderEvent(Event("generation-drift-session", 2, AvatarConversationEventType.AssistantSpeechStarted, "utt-stable")); Tick(c);

        int activeGeneration = c.ActiveFaceGeneration;
        scheduler.SubmitReset();
        int unexpectedGeneration = scheduler.CurrentGeneration;
        Assert(unexpectedGeneration != activeGeneration, "external reset changes scheduler generation");

        var frame = Event("generation-drift-session", 3, AvatarConversationEventType.FaceFrame, "utt-stable", unexpectedGeneration);
        frame.TargetDspTime = AudioSettings.dspTime + 1d;
        Assert(c.SubmitProviderEvent(frame), "frame enters provider ingress");
        Tick(c);
        Assert(scheduler.BufferedFrameCount == 0,
            "a new scheduler generation cannot silently join an already active utterance");
        Pass(nameof(FaceFramesRejectGenerationChangesDuringAnActiveUtterance));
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

    private static void SchedulerRejectsInvalidAndExpiredTimestamps()
    {
        var (_, scheduler, _) = CreateWithFaceDriver();
        int generation = scheduler.CurrentGeneration;
        Assert(!scheduler.SubmitFrameAtDspTime(default, double.NaN, generation), "NaN timestamp rejected");
        Assert(!scheduler.SubmitFrameAtDspTime(default, double.PositiveInfinity, generation), "infinite timestamp rejected");
        AudioSettings.dspTime = 10;
        TickScheduler(scheduler);
        Assert(!scheduler.SubmitFrameAtDspTime(default, 10, generation), "already-observed timestamp rejected");
        Assert(!scheduler.SubmitFrameAtDspTime(default, 9, generation), "expired timestamp rejected");
        Pass(nameof(SchedulerRejectsInvalidAndExpiredTimestamps));
    }

    private static void SchedulerAppliesFramesInDspOrder()
    {
        var (_, scheduler, driver) = CreateWithFaceDriver();
        AudioSettings.dspTime = 20;
        int generation = scheduler.CurrentGeneration;
        var later = new AvatarFaceFrame { Viseme = AvatarViseme.O, VisemeWeight = 0.9f };
        var earlier = new AvatarFaceFrame { Viseme = AvatarViseme.A, VisemeWeight = 0.4f };
        Assert(scheduler.SubmitFrameAtDspTime(later, 22, generation), "later frame queued first");
        Assert(scheduler.SubmitFrameAtDspTime(earlier, 21, generation), "earlier frame inserted in timestamp order");
        AudioSettings.dspTime = 21;
        TickScheduler(scheduler);
        Assert(driver.LastFrame.Viseme == AvatarViseme.A, "only due earlier frame is applied at its DSP time");
        Assert(scheduler.BufferedFrameCount == 1, "future frame remains buffered");
        AudioSettings.dspTime = 22;
        TickScheduler(scheduler);
        Assert(driver.LastFrame.Viseme == AvatarViseme.O, "later frame applies at its own DSP time");
        Assert(scheduler.BufferedFrameCount == 0, "due frame queue drains");
        Pass(nameof(SchedulerAppliesFramesInDspOrder));
    }


    private static void SchedulerResetAcceptsNewDspClockEpoch()
    {
        var (_, scheduler, driver) = CreateWithFaceDriver();
        AudioSettings.dspTime = 140d;
        int oldGeneration = scheduler.CurrentGeneration;
        Assert(scheduler.SubmitFrameAtDspTime(default, 141d, oldGeneration),
            "old DSP epoch frame queues before reset");
        TickScheduler(scheduler);
        typeof(AvatarTimestampedFaceFrameScheduler)
            .GetMethod("OnAudioConfigurationChanged", BindingFlags.Instance | BindingFlags.NonPublic)!
            .Invoke(scheduler, new object[] { true });
        int newGeneration = scheduler.CurrentGeneration;
        Assert(newGeneration != oldGeneration, "reset establishes a new face generation");

        // Simulate Unity audio output reinitialization resetting its DSP clock.
        AudioSettings.dspTime = 2d;
        TickScheduler(scheduler);
        Assert(scheduler.SubmitFrameAtDspTime(
            new AvatarFaceFrame { Viseme = AvatarViseme.O, VisemeWeight = 1f },
            3d, newGeneration),
            "new generation accepts timestamps from the restarted DSP clock");
        AudioSettings.dspTime = 3d;
        TickScheduler(scheduler);
        Assert(driver.LastFrame.Viseme == AvatarViseme.O,
            "new-epoch facial frame is applied at its restarted DSP timestamp");
        Pass(nameof(SchedulerResetAcceptsNewDspClockEpoch));
    }

    private static void SchedulerResetDiscardsQueuedFrames()
    {
        var (_, scheduler, driver) = CreateWithFaceDriver();
        AudioSettings.dspTime = 30;
        int generation = scheduler.CurrentGeneration;
        var frame = new AvatarFaceFrame { Viseme = AvatarViseme.O, VisemeWeight = 1f };
        Assert(scheduler.SubmitFrameAtDspTime(frame, 31, generation), "frame queued before reset");
        scheduler.SubmitReset();
        Assert(scheduler.BufferedFrameCount == 0, "reset immediately clears buffered frames");
        Assert(!scheduler.SubmitFrameAtDspTime(frame, 32, generation), "old generation rejected after reset");
        TickScheduler(scheduler);
        Assert(driver.ResetCount > 0, "reset is applied on scheduler update");
        Pass(nameof(SchedulerResetDiscardsQueuedFrames));
    }

    private static void SchedulerCapacityIsBounded()
    {
        var (_, scheduler, _) = CreateWithFaceDriver();
        AudioSettings.dspTime = 40;
        int generation = scheduler.CurrentGeneration;
        for (int i = 1; i <= 256; i++)
            Assert(scheduler.SubmitFrameAtDspTime(default, 40 + i, generation), "scheduler accepts frames up to capacity");
        Assert(scheduler.BufferedFrameCount == 256, "buffer never exceeds configured capacity");
        Assert(!scheduler.SubmitFrameAtDspTime(default, 400, generation), "frame beyond capacity and ordering horizon rejected");
        Assert(scheduler.BufferedFrameCount == 256, "overflow cannot grow memory without bound");
        Pass(nameof(SchedulerCapacityIsBounded));
    }

    private static void SchedulerCapacityPreservesEarlierFrames()
    {
        var (_, scheduler, _) = CreateWithFaceDriver();
        AudioSettings.dspTime = 100;
        int generation = scheduler.CurrentGeneration;
        for (int i = 1; i <= 256; i++)
            Assert(scheduler.SubmitFrameAtDspTime(default, 100 + i, generation), "initial frame accepted");
        var priorityFrame = new AvatarFaceFrame { Viseme = AvatarViseme.A, VisemeWeight = 0.8f };
        Assert(scheduler.SubmitFrameAtDspTime(priorityFrame, 100.5, generation),
            "earlier frame displaces the farthest future frame at capacity");
        Assert(scheduler.BufferedFrameCount == 256, "priority insertion keeps capacity bounded");
        Assert(!scheduler.SubmitFrameAtDspTime(default, 357, generation),
            "farthest future frame was evicted and later frame remains rejected");
        AudioSettings.dspTime = 100.5;
        TickScheduler(scheduler);
        Assert(scheduler.BufferedFrameCount == 255, "priority frame remains first and is applied at its target time");
        Pass(nameof(SchedulerCapacityPreservesEarlierFrames));
    }

    private static void SpeechTimelineMapsOffsetsToScheduledAudioClock()
    {
        var (_, scheduler, driver) = CreateWithFaceDriver();
        AudioSettings.dspTime = 50;
        int generation = scheduler.CurrentGeneration;
        var frames = new[]
        {
            new AvatarFaceFrame { Viseme = AvatarViseme.A, VisemeWeight = 0.3f },
            new AvatarFaceFrame { Viseme = AvatarViseme.O, VisemeWeight = 0.8f }
        };
        var offsets = new[] { 0.1d, 0.25d };
        Assert(AvatarSpeechDspTimeline.SubmitChunk(scheduler, frames, offsets, 50d, generation) == 2,
            "both frames map onto the scheduled audio DSP start");
        AudioSettings.dspTime = 50.1d;
        TickScheduler(scheduler);
        Assert(driver.LastFrame.Viseme == AvatarViseme.A, "first viseme aligns to audio-relative offset");
        AudioSettings.dspTime = 50.25d;
        TickScheduler(scheduler);
        Assert(driver.LastFrame.Viseme == AvatarViseme.O, "second viseme aligns to its audio-relative offset");
        Pass(nameof(SpeechTimelineMapsOffsetsToScheduledAudioClock));
    }

    private static void SpeechTimelineMapsVisemeCuesToCoarticulationScheduler()
    {
        var (_, scheduler, driver) = CreateWithFaceDriver();
        AudioSettings.dspTime = 130d;
        int generation = scheduler.CurrentGeneration;
        var cues = new[]
        {
            new AvatarSpeechVisemeCue(0.1d, AvatarViseme.A, 1f),
            new AvatarSpeechVisemeCue(0.3d, AvatarViseme.O, 1f)
        };
        Assert(AvatarSpeechDspTimeline.SubmitVisemeChunk(
            scheduler, cues, 130d, 0.5d, 0.1d, generation) == 2,
            "provider-relative viseme cues map to the scheduled audio DSP clock");
        AudioSettings.dspTime = 130.3d;
        TickScheduler(scheduler);
        Assert(driver.LastBlend.FirstViseme == AvatarViseme.A &&
               driver.LastBlend.SecondViseme == AvatarViseme.O,
            "provider cue adapter reaches live two-channel scheduler output");
        Pass(nameof(SpeechTimelineMapsVisemeCuesToCoarticulationScheduler));
    }

    private static void SpeechTimelineRejectsMalformedVisemeCuesAtomically()
    {
        var (_, scheduler, _) = CreateWithFaceDriver();
        AudioSettings.dspTime = 140d;
        int generation = scheduler.CurrentGeneration;
        var duplicateOffsets = new[]
        {
            new AvatarSpeechVisemeCue(0.1d, AvatarViseme.A, 1f),
            new AvatarSpeechVisemeCue(0.1d, AvatarViseme.O, 1f)
        };
        Assert(AvatarSpeechDspTimeline.SubmitVisemeChunk(
            scheduler, duplicateOffsets, 140d, 0.5d, 0.05d, generation) == 0,
            "duplicate provider cue offsets are rejected");
        var audioEndsBeforeLastCue = new[]
        {
            new AvatarSpeechVisemeCue(0.1d, AvatarViseme.A, 1f),
            new AvatarSpeechVisemeCue(0.3d, AvatarViseme.O, 1f)
        };
        Assert(AvatarSpeechDspTimeline.SubmitVisemeChunk(
            scheduler, audioEndsBeforeLastCue, 140d, 0.3d, 0.05d, generation) == 0,
            "audio end must follow the final provider cue");
        Assert(scheduler.BufferedVisemeKeyframeCount == 0,
            "malformed provider cue chunks do not partially reach the scheduler");
        Pass(nameof(SpeechTimelineRejectsMalformedVisemeCuesAtomically));
    }

    private static void SpeechTimelineRejectsMalformedChunksAtomically()
    {
        var (_, scheduler, _) = CreateWithFaceDriver();
        AudioSettings.dspTime = 60;
        int generation = scheduler.CurrentGeneration;
        var frames = new[] { default(AvatarFaceFrame), default(AvatarFaceFrame) };
        Assert(AvatarSpeechDspTimeline.SubmitChunk(scheduler, frames, new[] { 0.2d, 0.1d }, 60d, generation) == 0,
            "non-monotonic offsets reject the entire chunk");
        Assert(scheduler.BufferedFrameCount == 0, "invalid chunk cannot partially enqueue frames");
        Assert(AvatarSpeechDspTimeline.SubmitChunk(scheduler, frames, new[] { 0d, double.NaN }, 60d, generation) == 0,
            "non-finite offset rejects the entire chunk");
        Assert(scheduler.BufferedFrameCount == 0, "malformed timestamp leaves scheduler untouched");
        Assert(AvatarSpeechDspTimeline.SubmitChunk(scheduler, frames, new[] { 0.1d, 0.2d }, 60d, generation + 1) == 0,
            "stale generation cannot enqueue chunk frames");
        Pass(nameof(SpeechTimelineRejectsMalformedChunksAtomically));
    }

    private static void SpeechTimelineCapacityRejectionIsAtomic()
    {
        var (_, scheduler, _) = CreateWithFaceDriver();
        AudioSettings.dspTime = 70;
        int generation = scheduler.CurrentGeneration;
        for (int i = 1; i <= 255; i++)
            Assert(scheduler.SubmitFrameAtDspTime(default, 70 + i, generation), "existing frame accepted");

        var chunk = new[]
        {
            new AvatarFaceFrame { Viseme = AvatarViseme.A, VisemeWeight = 0.5f },
            new AvatarFaceFrame { Viseme = AvatarViseme.O, VisemeWeight = 0.7f }
        };
        int accepted = AvatarSpeechDspTimeline.SubmitChunk(
            scheduler, chunk, new[] { 400d, 401d }, 70d, generation);
        Assert(accepted == 0, "chunk rejected when its tail would be trimmed by capacity");
        Assert(scheduler.BufferedFrameCount == 255,
            "capacity rejection leaves the pre-existing queue unchanged");
        Pass(nameof(SpeechTimelineCapacityRejectionIsAtomic));
    }

    private static void VisemeCoarticulationUsesAudioDspTime()
    {
        var keys = new[]
        {
            new AvatarVisemeKeyframe(10d, AvatarViseme.A, 1f),
            new AvatarVisemeKeyframe(10.2d, AvatarViseme.O, 0.8f),
            new AvatarVisemeKeyframe(10.5d, AvatarViseme.U, 0.6f)
        };
        Assert(AvatarVisemeCoarticulation.TryEvaluate(keys, 10.1d, 0.1d, out var before),
            "valid DSP timeline evaluates");
        Assert(before.FirstViseme == AvatarViseme.A && before.SecondViseme == AvatarViseme.Silence,
            "outside transition window previous viseme remains isolated");
        Assert(AvatarVisemeCoarticulation.TryEvaluate(keys, 10.2d, 0.1d, out var midpoint),
            "phoneme boundary evaluates");
        Assert(midpoint.FirstViseme == AvatarViseme.A && midpoint.SecondViseme == AvatarViseme.O,
            "boundary contains both neighbouring visemes");
        Assert(Math.Abs(midpoint.FirstWeight - 0.5f) < 0.001f &&
               Math.Abs(midpoint.SecondWeight - 0.4f) < 0.001f,
            "smoothstep midpoint blends both viseme weights");
        Assert(AvatarVisemeCoarticulation.TryEvaluate(keys, 10.3d, 0.1d, out var after),
            "post-transition timeline evaluates");
        Assert(after.FirstViseme == AvatarViseme.O && after.SecondViseme == AvatarViseme.Silence,
            "completed transition advances to next phoneme");

        var shortPhoneme = new[]
        {
            new AvatarVisemeKeyframe(2d, AvatarViseme.A, 1f),
            new AvatarVisemeKeyframe(2.04d, AvatarViseme.O, 1f),
            new AvatarVisemeKeyframe(2.3d, AvatarViseme.U, 1f)
        };
        Assert(AvatarVisemeCoarticulation.TryEvaluate(shortPhoneme, 2.04d, 0.1d, out var shortMidpoint),
            "short phoneme timeline evaluates");
        Assert(Math.Abs(shortMidpoint.FirstWeight - 0.5f) < 0.001f &&
               Math.Abs(shortMidpoint.SecondWeight - 0.5f) < 0.001f,
            "transition window contracts to fit short phoneme duration");
        Assert(AvatarVisemeCoarticulation.TryEvaluate(shortPhoneme, 2.061d, 0.1d, out var shortAfter),
            "short phoneme completion evaluates");
        Assert(shortAfter.FirstViseme == AvatarViseme.O && shortAfter.SecondViseme == AvatarViseme.Silence,
            "short phoneme completes before following transition");
        Pass(nameof(VisemeCoarticulationUsesAudioDspTime));
    }


    private static void VisemeCoarticulationRemainsSilentBeforeScheduledStart()
    {
        var keys = new[]
        {
            new AvatarVisemeKeyframe(120.1d, AvatarViseme.A, 1f),
            new AvatarVisemeKeyframe(120.3d, AvatarViseme.O, 1f)
        };
        Assert(AvatarVisemeCoarticulation.TryEvaluate(keys, 120.099d, 0.05d, out var before),
            "pre-start DSP time is a valid evaluation point");
        Assert(before.FirstViseme == AvatarViseme.Silence && before.FirstWeight == 0f,
            "scheduled viseme timeline stays silent before first phoneme");
        Assert(AvatarVisemeCoarticulation.TryEvaluate(keys, 120.1d, 0.05d, out var atStart),
            "exact start DSP time is valid");
        Assert(atStart.FirstViseme == AvatarViseme.A && atStart.FirstWeight == 1f,
            "first phoneme starts exactly at its scheduled DSP time");
        Pass(nameof(VisemeCoarticulationRemainsSilentBeforeScheduledStart));
    }

    private static void ZeroWindowCoarticulationSwitchesAtBoundary()
    {
        var keys = new[]
        {
            new AvatarVisemeKeyframe(3d, AvatarViseme.A, 1f),
            new AvatarVisemeKeyframe(3.1d, AvatarViseme.O, 0.75f)
        };
        Assert(AvatarVisemeCoarticulation.TryEvaluate(keys, 3.099d, 0d, out var before) &&
               before.FirstViseme == AvatarViseme.A,
            "instantaneous transition keeps outgoing phoneme before boundary");
        Assert(AvatarVisemeCoarticulation.TryEvaluate(keys, 3.1d, 0d, out var atBoundary) &&
               atBoundary.FirstViseme == AvatarViseme.O,
            "instantaneous transition selects incoming phoneme at exact boundary");
        Pass(nameof(ZeroWindowCoarticulationSwitchesAtBoundary));
    }

    private static void VisemeCoarticulationRejectsMalformedTimelines()
    {
        var duplicateTimes = new[]
        {
            new AvatarVisemeKeyframe(1d, AvatarViseme.A, 1f),
            new AvatarVisemeKeyframe(1d, AvatarViseme.O, 1f)
        };
        var invalidWeight = new[]
        {
            new AvatarVisemeKeyframe(1d, AvatarViseme.A, 1.2f)
        };
        Assert(!AvatarVisemeCoarticulation.TryEvaluate(duplicateTimes, 1d, 0.05d, out _),
            "duplicate timestamps reject ambiguous phoneme order");
        Assert(!AvatarVisemeCoarticulation.TryEvaluate(invalidWeight, 1d, 0.05d, out _),
            "out-of-range weights rejected");
        Assert(!AvatarVisemeCoarticulation.TryEvaluate(invalidWeight, double.NaN, 0.05d, out _),
            "non-finite DSP time rejected");
        Assert(!AvatarVisemeCoarticulation.TryEvaluate(invalidWeight, 1d, -0.01d, out _),
            "negative transition window rejected");
        Pass(nameof(VisemeCoarticulationRejectsMalformedTimelines));
    }


    private static void VisemeCoarticulationRejectsOversizedTimelines()
    {
        var keys = new AvatarVisemeKeyframe[AvatarVisemeCoarticulation.MaxKeyframes + 1];
        for (int i = 0; i < keys.Length; i++)
            keys[i] = new AvatarVisemeKeyframe(i * 0.02d, AvatarViseme.A, 1f);
        Assert(!AvatarVisemeCoarticulation.TryEvaluate(keys, 1d, 0.05d, out _),
            "oversized timelines are rejected before per-frame evaluation work");
        Pass(nameof(VisemeCoarticulationRejectsOversizedTimelines));
    }

    private static void SchedulerAppliesCoarticulatedTimelineOnDspClock()
    {
        var (_, scheduler, driver) = CreateWithFaceDriver();
        AudioSettings.dspTime = 80d;
        int generation = scheduler.CurrentGeneration;
        var timeline = new[]
        {
            new AvatarVisemeKeyframe(80.1d, AvatarViseme.A, 1f),
            new AvatarVisemeKeyframe(80.3d, AvatarViseme.O, 1f)
        };
        Assert(scheduler.SubmitVisemeTimeline(timeline, 0.1d, 80.5d, generation),
            "valid coarticulation timeline is accepted by the production scheduler");
        Assert(scheduler.BufferedVisemeKeyframeCount == 2, "timeline is retained in the bounded scheduler");
        AudioSettings.dspTime = 80.3d;
        TickScheduler(scheduler);
        Assert(driver.LastBlend.FirstViseme == AvatarViseme.A &&
               driver.LastBlend.SecondViseme == AvatarViseme.O,
            "scheduler sends both simultaneous phonemes to the facial driver");
        Assert(Math.Abs(driver.LastBlend.FirstWeight - 0.5f) < 0.001f &&
               Math.Abs(driver.LastBlend.SecondWeight - 0.5f) < 0.001f,
            "facial driver receives DSP-time crossfade weights");
        AudioSettings.dspTime = 80.49d;
        TickScheduler(scheduler);
        Assert(driver.LastBlend.FirstViseme == AvatarViseme.O &&
               driver.LastBlend.FirstWeight == 1f,
            "final phoneme remains active until the scheduled audio end");
        AudioSettings.dspTime = 80.5d;
        TickScheduler(scheduler);
        Assert(driver.LastBlend.FirstViseme == AvatarViseme.Silence &&
               scheduler.BufferedVisemeKeyframeCount == 0,
            "timeline releases viseme ownership at the scheduled audio end");
        Pass(nameof(SchedulerAppliesCoarticulatedTimelineOnDspClock));
    }

    private static void SchedulerResetInvalidatesCoarticulatedTimeline()
    {
        var (_, scheduler, driver) = CreateWithFaceDriver();
        AudioSettings.dspTime = 90d;
        int generation = scheduler.CurrentGeneration;
        var timeline = new[]
        {
            new AvatarVisemeKeyframe(90.1d, AvatarViseme.A, 1f),
            new AvatarVisemeKeyframe(90.3d, AvatarViseme.O, 1f)
        };
        Assert(scheduler.SubmitVisemeTimeline(timeline, 0.05d, 90.5d, generation), "timeline accepted before reset");
        scheduler.SubmitReset();
        Assert(scheduler.BufferedVisemeKeyframeCount == 0, "reset clears coarticulation timeline immediately");
        Assert(!scheduler.SubmitVisemeTimeline(timeline, 0.05d, 100.5d, generation),
            "stale utterance generation cannot restore its timeline");
        TickScheduler(scheduler);
        Assert(driver.ResetCount > 0, "main-thread reset clears facial state after timeline cancellation");
        Pass(nameof(SchedulerResetInvalidatesCoarticulatedTimeline));
    }

    private static void SchedulerSnapshotsSubmittedVisemeTimeline()
    {
        var (_, scheduler, driver) = CreateWithFaceDriver();
        AudioSettings.dspTime = 110d;
        int generation = scheduler.CurrentGeneration;
        var timeline = new[]
        {
            new AvatarVisemeKeyframe(110.1d, AvatarViseme.A, 1f),
            new AvatarVisemeKeyframe(110.3d, AvatarViseme.O, 1f)
        };
        Assert(scheduler.SubmitVisemeTimeline(timeline, 0.1d, 110.5d, generation),
            "timeline accepted before caller reuses its array");
        timeline[1] = new AvatarVisemeKeyframe(110.3d, AvatarViseme.E, 1f);
        AudioSettings.dspTime = 110.3d;
        TickScheduler(scheduler);
        Assert(driver.LastBlend.SecondViseme == AvatarViseme.O,
            "scheduler evaluates its private snapshot rather than caller-mutated memory");
        Pass(nameof(SchedulerSnapshotsSubmittedVisemeTimeline));
    }

    private static void SchedulerAppendsContinuousSpeechChunks()
    {
        var (_, scheduler, _) = CreateWithFaceDriver();
        AudioSettings.dspTime = 120d;
        int generation = scheduler.CurrentGeneration;
        var first = new[]
        {
            new AvatarVisemeKeyframe(120.1d, AvatarViseme.A, 1f),
            new AvatarVisemeKeyframe(120.2d, AvatarViseme.O, 1f)
        };
        var second = new[]
        {
            new AvatarVisemeKeyframe(120.4d, AvatarViseme.E, 1f),
            new AvatarVisemeKeyframe(120.5d, AvatarViseme.U, 1f)
        };

        Assert(scheduler.SubmitVisemeTimeline(first, 0.05d, 120.3d, generation),
            "first audio chunk establishes the speech timeline");
        Assert(scheduler.SubmitVisemeTimeline(second, 0.05d, 120.6d, generation),
            "later audio chunk appends to the active speech timeline");
        Assert(scheduler.BufferedVisemeKeyframeCount == 4,
            "appending preserves all earlier keyframes instead of replacing them");
        Assert(!scheduler.SubmitVisemeTimeline(
            new[] { new AvatarVisemeKeyframe(120.45d, AvatarViseme.A, 1f) },
            0.05d, 120.7d, generation),
            "overlapping or out-of-order chunks are rejected atomically");
        Assert(scheduler.BufferedVisemeKeyframeCount == 4,
            "rejected overlap leaves the previously accepted timeline unchanged");
        Pass(nameof(SchedulerAppendsContinuousSpeechChunks));
    }

    private static void SchedulerTimelineCapacityRejectsAppendAtomically()
    {
        var (_, scheduler, driver) = CreateWithFaceDriver();
        AudioSettings.dspTime = 130d;
        int generation = scheduler.CurrentGeneration;
        var initial = new AvatarVisemeKeyframe[AvatarVisemeCoarticulation.MaxKeyframes - 1];
        for (int i = 0; i < initial.Length; i++)
            initial[i] = new AvatarVisemeKeyframe(130.01d + i * 0.01d, AvatarViseme.A, 1f);

        double initialEnd = initial[initial.Length - 1].DspTime + 0.02d;
        Assert(scheduler.SubmitVisemeTimeline(initial, 0.005d, initialEnd, generation),
            "timeline just below the keyframe limit is accepted");

        var overflow = new[]
        {
            new AvatarVisemeKeyframe(initialEnd + 0.01d, AvatarViseme.O, 1f),
            new AvatarVisemeKeyframe(initialEnd + 0.02d, AvatarViseme.E, 1f)
        };
        Assert(!scheduler.SubmitVisemeTimeline(overflow, 0.005d, initialEnd + 0.04d, generation),
            "append that exceeds the total utterance keyframe budget is rejected");
        Assert(scheduler.BufferedVisemeKeyframeCount == initial.Length,
            "capacity rejection leaves every previously accepted keyframe intact");

        AudioSettings.dspTime = initial[initial.Length - 1].DspTime;
        TickScheduler(scheduler);
        Assert(driver.LastBlend.FirstViseme == AvatarViseme.A,
            "the original timeline remains evaluable after an oversized append is rejected");
        Pass(nameof(SchedulerTimelineCapacityRejectsAppendAtomically));
    }

    private static void CoarticulatedTimelineOwnsVisemeSubmissionExclusively()
    {
        var (_, scheduler, _) = CreateWithFaceDriver();
        AudioSettings.dspTime = 100d;
        int generation = scheduler.CurrentGeneration;
        var timeline = new[]
        {
            new AvatarVisemeKeyframe(100.1d, AvatarViseme.A, 1f),
            new AvatarVisemeKeyframe(100.3d, AvatarViseme.O, 1f)
        };
        Assert(scheduler.SubmitVisemeTimeline(timeline, 0.05d, 100.5d, generation), "coarticulation timeline accepted");
        Assert(!scheduler.SubmitFrameAtDspTime(default, 100.15d, generation),
            "legacy single-frame submission cannot compete with coarticulation ownership");
        Assert(!scheduler.SubmitFramesAtDspTimes(
            new[] { default(AvatarFaceFrame) }, new[] { 100.2d }, generation),
            "legacy chunk submission cannot compete with coarticulation ownership");
        Pass(nameof(CoarticulatedTimelineOwnsVisemeSubmissionExclusively));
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

    private static AvatarRealtimeAudioPacket MakeAudioPacket(long sequence, string stream = "stream-A", int payloadBytes = 640)
    {
        var payload = new byte[payloadBytes];
        AvatarRealtimeAudioPacket packet;
        Assert(AvatarRealtimeAudioPacket.TryCreate(
            "session-A", stream, null, sequence, AvatarAudioDirection.Input,
            AvatarAudioCodec.Pcm16, AvatarAudioSampleFormat.Signed16,
            16000, 1, 20, payload, 1024, out packet), "valid PCM packet should be accepted");
        return packet;
    }

    private static void AudioPacketValidationAndPayloadIsolation()
    {
        var original = new byte[640];
        original[0] = 12;
        AvatarRealtimeAudioPacket packet;
        Assert(AvatarRealtimeAudioPacket.TryCreate(
            "session-A", "stream-A", "utterance-A", 0, AvatarAudioDirection.Output,
            AvatarAudioCodec.Pcm16, AvatarAudioSampleFormat.Signed16,
            16000, 1, 20, original, 1024, out packet), "valid output packet accepted");
        original[0] = 99;
        Assert(packet.CopyPayload()[0] == 12, "packet snapshots caller payload");
        var exposed = packet.CopyPayload();
        exposed[0] = 77;
        Assert(packet.CopyPayload()[0] == 12, "payload accessor returns an isolated copy");

        Assert(!AvatarRealtimeAudioPacket.TryCreate(
            "session-A", "stream-A", null, 0, AvatarAudioDirection.Output,
            AvatarAudioCodec.Pcm16, AvatarAudioSampleFormat.Signed16,
            16000, 1, 20, new byte[640], 1024, out _),
            "output packet without utterance is rejected");
        Assert(!AvatarRealtimeAudioPacket.TryCreate(
            "session-A", "stream-A", null, 0, AvatarAudioDirection.Input,
            AvatarAudioCodec.Pcm16, AvatarAudioSampleFormat.Float32,
            16000, 1, 20, new byte[640], 1024, out _),
            "codec and sample-format mismatch is rejected");
        Assert(!AvatarRealtimeAudioPacket.TryCreate(
            "session-A", "stream-A", null, 0, AvatarAudioDirection.Input,
            AvatarAudioCodec.Pcm16, AvatarAudioSampleFormat.Signed16,
            16000, 1, 20, new byte[639], 1024, out _),
            "PCM payload length mismatch is rejected");
        Assert(!AvatarRealtimeAudioPacket.TryCreate(
            "session-A", "stream-A", null, 0, AvatarAudioDirection.Input,
            AvatarAudioCodec.Pcm16, AvatarAudioSampleFormat.Signed16,
            16000, 1, 20, new byte[640], 639, out _),
            "oversized payload is rejected");
        Pass(nameof(AudioPacketValidationAndPayloadIsolation));
    }

    private static void AudioPacketQueueEnforcesPacketAndByteBounds()
    {
        var queue = new AvatarRealtimeAudioPacketBuffer(2, 2000);
        Assert(queue.TryEnqueue(MakeAudioPacket(0)), "first packet enqueued");
        Assert(queue.TryEnqueue(MakeAudioPacket(1)), "second packet enqueued");
        Assert(!queue.TryEnqueue(MakeAudioPacket(2)), "packet-count capacity rejects third packet");
        Assert(queue.Count == 2 && queue.BufferedBytes == 1280,
            "queue must never exceed configured packet/byte limits");
        Assert(queue.TryDequeue(out var removed) && removed.Sequence == 0,
            "dequeue returns oldest packet");
        Assert(queue.BufferedBytes == 640, "dequeue releases byte budget");
        Assert(queue.TryEnqueue(MakeAudioPacket(2)), "capacity becomes available after dequeue");

        var byteBounded = new AvatarRealtimeAudioPacketBuffer(10, 1000);
        Assert(byteBounded.TryEnqueue(MakeAudioPacket(0)), "packet fitting byte budget accepted");
        Assert(!byteBounded.TryEnqueue(MakeAudioPacket(1)), "byte budget rejects packet before overflow");
        Assert(byteBounded.BufferedBytes == 640, "rejected packet does not change byte accounting");
        var tooSmall = new AvatarRealtimeAudioPacketBuffer(10, 500);
        Assert(!tooSmall.TryEnqueue(MakeAudioPacket(0)), "single packet larger than total byte budget is rejected");
        Assert(tooSmall.Count == 0 && tooSmall.BufferedBytes == 0,
            "oversized packet leaves an empty queue unchanged");
        var durationBounded = new AvatarRealtimeAudioPacketBuffer(10, 8192, 30);
        Assert(durationBounded.TryEnqueue(MakeAudioPacket(0)), "packet fits media-duration budget");
        Assert(!durationBounded.TryEnqueue(MakeAudioPacket(1)), "queue rejects packets beyond media-duration budget");
        Assert(durationBounded.BufferedDurationMilliseconds == 20,
            "duration accounting remains within configured latency budget");
        Assert(durationBounded.TryDequeue(out _), "duration-bounded queue drains");
        Assert(durationBounded.BufferedDurationMilliseconds == 0, "dequeue releases duration budget");
        Pass(nameof(AudioPacketQueueEnforcesPacketAndByteBounds));
    }

    private static void AudioPacketQueueTracksGapsAndRejectsReplay()
    {
        var queue = new AvatarRealtimeAudioPacketBuffer(8, 8192);
        Assert(queue.TryEnqueue(MakeAudioPacket(0)), "initial sequence accepted");
        Assert(!queue.TryEnqueue(MakeAudioPacket(0)), "duplicate sequence rejected");
        Assert(queue.TryEnqueue(MakeAudioPacket(0, "stream-B", 640)),
            "new stream accepts an independent sequence zero");
        Assert(queue.TryEnqueue(MakeAudioPacket(3)), "forward sequence accepted with detectable gap");
        Assert(queue.SequenceGapCount == 2, "missing sequence count recorded without renumbering");
        Assert(!queue.TryEnqueue(MakeAudioPacket(2)), "regressing sequence rejected");
        queue.ForgetStream("session-A", "stream-A");
        Assert(queue.Count == 1 && queue.BufferedBytes == 640,
            "disposing a stream flushes only its queued packets and preserves other streams");
        Assert(queue.TryEnqueue(MakeAudioPacket(0)), "disposed stream identity can be explicitly reset");
        Pass(nameof(AudioPacketQueueTracksGapsAndRejectsReplay));
    }

}
