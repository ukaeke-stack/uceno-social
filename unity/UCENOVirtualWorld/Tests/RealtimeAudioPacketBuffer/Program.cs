using UCENO.VirtualWorld;

static class PacketBufferTests
{
    private static int passed;

    private static void Check(bool value, string message)
    {
        if (!value) throw new Exception("ASSERTION FAILED: " + message);
    }

    private static AvatarRealtimeAudioPacket Packet(
        string session, string stream, long sequence, int durationMs = 20)
    {
        int payloadBytes = 16000 * durationMs / 1000 * 2;
        var bytes = new byte[payloadBytes];
        Check(AvatarRealtimeAudioPacket.TryCreate(
            session, stream, null, sequence, AvatarAudioDirection.Input,
            AvatarAudioCodec.Pcm16, AvatarAudioSampleFormat.Signed16,
            16000, 1, durationMs, bytes, 4096, out var packet),
            "valid PCM packet should be created");
        return packet;
    }

    private static void Pass(string name)
    {
        passed++;
        Console.WriteLine("PASS " + name);
    }

    private static void SessionAndStreamIdentityAreIsolated()
    {
        var queue = new AvatarRealtimeAudioPacketBuffer(8, 8192);
        Check(queue.TryEnqueue(Packet("session-A", "same-stream", 0)), "first session accepted");
        Check(queue.TryEnqueue(Packet("session-B", "same-stream", 0)), "same stream ID in another session has independent sequence");
        Check(queue.TryEnqueue(Packet("session-A", "same-stream", 1)), "first session sequence advances");
        queue.ForgetStream("session-A", "same-stream");
        Check(queue.Count == 1 && queue.BufferedBytes == 640,
            "forgetting one session stream preserves the other session's packet");
        Check(queue.TryEnqueue(Packet("session-B", "same-stream", 1)),
            "other session sequence history remains intact");
        Pass(nameof(SessionAndStreamIdentityAreIsolated));
    }

    private static void DurationBudgetIsAtomic()
    {
        var queue = new AvatarRealtimeAudioPacketBuffer(16, 65536, 100);
        Check(queue.TryEnqueue(Packet("session", "stream", 0, 60)), "first duration packet accepted");
        Check(!queue.TryEnqueue(Packet("session", "stream", 1, 60)), "packet exceeding remaining duration budget rejected");
        Check(queue.Count == 1 && queue.BufferedDurationMilliseconds == 60 &&
              queue.BufferedBytes == 1920, "rejected packet changes no queue accounting");
        Check(queue.TryDequeue(out _), "queued packet drains");
        Check(queue.BufferedDurationMilliseconds == 0 && queue.BufferedBytes == 0,
            "dequeue releases both duration and byte budgets");
        Pass(nameof(DurationBudgetIsAtomic));
    }

    private static void ConcurrentProducersRespectHardBounds()
    {
        const int producers = 8;
        const int packetsPerProducer = 100;
        const int maxPackets = 37;
        var queue = new AvatarRealtimeAudioPacketBuffer(maxPackets, 65536, 1000);
        int accepted = 0;
        var workers = new Thread[producers];

        for (int p = 0; p < producers; p++)
        {
            int producer = p;
            workers[p] = new Thread(() =>
            {
                for (int i = 0; i < packetsPerProducer; i++)
                {
                    if (queue.TryEnqueue(Packet("session", "stream-" + producer, i)))
                        Interlocked.Increment(ref accepted);
                    Check(queue.Count <= maxPackets, "concurrent count never exceeds configured maximum");
                    Check(queue.BufferedBytes <= 65536, "concurrent byte count never exceeds configured maximum");
                    Check(queue.BufferedDurationMilliseconds <= 1000,
                        "concurrent media duration never exceeds configured maximum");
                }
            });
            workers[p].Start();
        }

        foreach (var worker in workers) worker.Join();
        Check(accepted == maxPackets && queue.Count == maxPackets,
            "exactly the configured packet capacity is accepted under contention");
        Check(queue.BufferedBytes == maxPackets * 640 &&
              queue.BufferedDurationMilliseconds == maxPackets * 20,
            "concurrent accounting equals accepted packet totals");
        Pass(nameof(ConcurrentProducersRespectHardBounds));
    }


    private sealed class FakePlaybackSink : IAvatarAudioPlaybackSink
    {
        public int Scheduled;
        public int Cancelled;
        public int Stopped;
        public bool Reject;
        public bool ThrowOnCancel;
        public bool ThrowOnStop;
        public double NextDspStart = 12.5d;

        public bool TrySchedule(AvatarRealtimeAudioPacket packet, out double scheduledStartDspTime)
        {
            Scheduled++;
            scheduledStartDspTime = NextDspStart;
            NextDspStart += packet.DurationMilliseconds / 1000d;
            return !Reject;
        }

        public void CancelUtterance(string sessionId, string utteranceId)
        {
            Cancelled++;
            if (ThrowOnCancel) throw new InvalidOperationException("fake cancel failure");
        }

        public void StopSession(string sessionId)
        {
            Stopped++;
            if (ThrowOnStop) throw new InvalidOperationException("fake stop failure");
        }
    }

    private static AvatarRealtimeAudioPacket OutputPacket(
        string session, string stream, string utterance, long sequence)
    {
        var bytes = new byte[640];
        Check(AvatarRealtimeAudioPacket.TryCreate(
            session, stream, utterance, sequence, AvatarAudioDirection.Output,
            AvatarAudioCodec.Pcm16, AvatarAudioSampleFormat.Signed16,
            16000, 1, 20, bytes, 1024, out var packet),
            "valid output PCM packet should be created");
        return packet;
    }

    private static void OutputPumpUsesSinkDspClockAndBounds()
    {
        var sink = new FakePlaybackSink();
        var pump = new AvatarRealtimeAudioOutputPump(sink, 4, 4096, 80);
        Check(pump.BeginUtterance("session-A", "stream-A", "utterance-A"),
            "accepted utterance opens output pump");
        Check(!pump.TryEnqueue(Packet("session-A", "stream-A", 0)),
            "input-direction packet cannot enter output queue");
        Check(!pump.TryEnqueue(OutputPacket("session-B", "stream-A", "utterance-A", 0)),
            "foreign session packet rejected");
        Check(!pump.TryEnqueue(OutputPacket("session-A", "stream-A", "other-utterance", 0)),
            "foreign utterance packet rejected");
        Check(pump.TryEnqueue(OutputPacket("session-A", "stream-A", "utterance-A", 0)),
            "valid output chunk queued");
        Check(pump.TryEnqueue(OutputPacket("session-A", "stream-A", "utterance-A", 1)),
            "second valid output chunk queued");

        var starts = new List<double>();
        pump.ChunkScheduled += (_, dspStart) => starts.Add(dspStart);
        Check(pump.Pump(1) == 1 && pump.Pump(8) == 1,
            "pump obeys caller's per-tick scheduling budget");
        Check(starts.Count == 2 && starts[0] == 12.5d &&
              Math.Abs(starts[1] - 12.52d) < 0.000001d,
            "published starts are the playback sink's actual DSP timestamps");
        Check(sink.Scheduled == 2 && pump.ScheduledChunkCount == 2,
            "successful chunks reconcile with playback sink");
        Pass(nameof(OutputPumpUsesSinkDspClockAndBounds));
    }

    private static void OutputPumpFailsClosedOnInvalidPlaybackClock()
    {
        var sink = new FakePlaybackSink { NextDspStart = double.NaN };
        var pump = new AvatarRealtimeAudioOutputPump(sink, 4, 4096);
        Check(pump.BeginUtterance("session-A", "stream-A", "utterance-A"),
            "utterance starts");
        Check(pump.TryEnqueue(OutputPacket("session-A", "stream-A", "utterance-A", 0)),
            "valid chunk queues");
        Check(pump.Pump(1) == 0 && pump.State == AvatarAudioOutputState.Faulted,
            "non-finite DSP clock faults output rather than fabricating a timestamp");
        Check(sink.Cancelled == 1 && !string.IsNullOrEmpty(pump.LastError),
            "fault cancels active utterance and records a bounded diagnostic");
        Check(!pump.TryEnqueue(OutputPacket("session-A", "stream-A", "utterance-A", 1)),
            "faulted pump rejects late output");
        Pass(nameof(OutputPumpFailsClosedOnInvalidPlaybackClock));
    }

    private static void OutputCancellationIsIdempotentAndRejectsLateChunks()
    {
        var sink = new FakePlaybackSink();
        var pump = new AvatarRealtimeAudioOutputPump(sink, 4, 4096);
        Check(pump.BeginUtterance("session-A", "stream-A", "utterance-A"),
            "utterance starts");
        Check(pump.TryEnqueue(OutputPacket("session-A", "stream-A", "utterance-A", 0)),
            "pending chunk queues");
        pump.CancelUtterance();
        pump.CancelUtterance();
        Check(sink.Cancelled == 1 && pump.State == AvatarAudioOutputState.Closed,
            "cancellation executes once and closes the output generation");
        Check(!pump.TryEnqueue(OutputPacket("session-A", "stream-A", "utterance-A", 1)),
            "late packet cannot revive cancelled utterance");
        Check(pump.Pump(4) == 0 && sink.Scheduled == 0,
            "queued audio is flushed before any playback scheduling");
        Pass(nameof(OutputCancellationIsIdempotentAndRejectsLateChunks));
    }


    private static void OutputTeardownSurvivesSinkExceptions()
    {
        var cancelSink = new FakePlaybackSink { ThrowOnCancel = true };
        var cancelPump = new AvatarRealtimeAudioOutputPump(cancelSink, 4, 4096);
        Check(cancelPump.BeginUtterance("session-A", "stream-A", "utterance-A"),
            "cancel-exception test session begins");
        cancelPump.CancelUtterance();
        Check(cancelPump.State == AvatarAudioOutputState.Closed &&
              cancelPump.LastError.Contains("cancellation failed"),
            "cancel exception is recorded and cannot prevent local teardown");
        Check(cancelPump.BeginUtterance("session-A", "stream-B", "utterance-B"),
            "closed pump can begin a fresh utterance after cancellation failure");

        var stopSink = new FakePlaybackSink { ThrowOnStop = true };
        var stopPump = new AvatarRealtimeAudioOutputPump(stopSink, 4, 4096);
        Check(stopPump.BeginUtterance("session-B", "stream-C", "utterance-C"),
            "stop-exception test session begins");
        stopPump.CloseSession();
        Check(stopPump.State == AvatarAudioOutputState.Closed &&
              stopPump.LastError.Contains("session stop failed"),
            "stop exception is recorded and local identity is cleared");

        var faultSink = new FakePlaybackSink { Reject = true, ThrowOnCancel = true };
        var faultPump = new AvatarRealtimeAudioOutputPump(faultSink, 4, 4096);
        Check(faultPump.BeginUtterance("session-C", "stream-D", "utterance-D"),
            "fault-exception test session begins");
        Check(faultPump.TryEnqueue(OutputPacket("session-C", "stream-D", "utterance-D", 0)),
            "fault-exception output packet queues");
        Check(faultPump.Pump(1) == 0 && faultPump.State == AvatarAudioOutputState.Faulted,
            "sink rejection still fails closed when cancellation also throws");
        Check(!faultPump.BeginUtterance("session-C", "stream-E", "utterance-E"),
            "faulted pump cannot be reused without constructing a fresh owner");
        Pass(nameof(OutputTeardownSurvivesSinkExceptions));
    }

    public static int Main()
    {
        SessionAndStreamIdentityAreIsolated();
        DurationBudgetIsAtomic();
        ConcurrentProducersRespectHardBounds();
        OutputPumpUsesSinkDspClockAndBounds();
        OutputPumpFailsClosedOnInvalidPlaybackClock();
        OutputCancellationIsIdempotentAndRejectsLateChunks();
        OutputTeardownSurvivesSinkExceptions();
        Console.WriteLine($"RESULT: {passed} realtime audio packet-buffer stress tests passed.");
        return 0;
    }
}
