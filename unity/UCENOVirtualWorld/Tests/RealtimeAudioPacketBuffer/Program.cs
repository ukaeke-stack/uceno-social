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
        public bool ThrowOnSchedule;
        public double NextDspStart = 12.5d;

        public bool TrySchedule(AvatarRealtimeAudioPacket packet, out double scheduledStartDspTime)
        {
            Scheduled++;
            if (ThrowOnSchedule) throw new InvalidOperationException("fake schedule failure");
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


    private static void OutputPumpRejectsOverlappingOrOutOfOrderDspChunks()
    {
        var sink = new FakePlaybackSink();
        var pump = new AvatarRealtimeAudioOutputPump(sink, 4, 4096);
        Check(pump.BeginUtterance("session-clock", "stream-clock", "utterance-clock"),
            "DSP ordering test session begins");
        Check(pump.TryEnqueue(OutputPacket("session-clock", "stream-clock", "utterance-clock", 0)) &&
              pump.TryEnqueue(OutputPacket("session-clock", "stream-clock", "utterance-clock", 1)),
            "two sequential audio chunks queue");
        int failures = 0;
        pump.PlaybackFailed += () => failures++;
        Check(pump.Pump(1) == 1, "first chunk schedules on the DSP clock");
        sink.NextDspStart = 12.51d;
        Check(pump.Pump(1) == 0 && pump.State == AvatarAudioOutputState.Faulted,
            "overlapping second chunk faults instead of desynchronizing audio and visemes");
        Check(failures == 1 && sink.Cancelled == 1,
            "timeline ordering fault cancels the utterance and notifies its owner");

        var backwardSink = new FakePlaybackSink();
        var backwardPump = new AvatarRealtimeAudioOutputPump(backwardSink, 4, 4096);
        Check(backwardPump.BeginUtterance("session-back", "stream-back", "utterance-back"),
            "backwards-clock test session begins");
        Check(backwardPump.TryEnqueue(OutputPacket("session-back", "stream-back", "utterance-back", 0)) &&
              backwardPump.TryEnqueue(OutputPacket("session-back", "stream-back", "utterance-back", 1)),
            "backwards-clock chunks queue");
        Check(backwardPump.Pump(1) == 1, "first backwards-clock chunk schedules");
        backwardSink.NextDspStart = 1d;
        Check(backwardPump.Pump(1) == 0 && backwardPump.State == AvatarAudioOutputState.Faulted,
            "backwards DSP clock is rejected");
        Pass(nameof(OutputPumpRejectsOverlappingOrOutOfOrderDspChunks));
    }

    private static void OutputPumpFailsClosedOnInvalidPlaybackClock()
    {
        var sink = new FakePlaybackSink { NextDspStart = double.NaN };
        var pump = new AvatarRealtimeAudioOutputPump(sink, 4, 4096);
        Check(pump.BeginUtterance("session-A", "stream-A", "utterance-A"),
            "utterance starts");
        Check(pump.TryEnqueue(OutputPacket("session-A", "stream-A", "utterance-A", 0)),
            "valid chunk queues");
        int failureNotifications = 0;
        pump.PlaybackFailed += () => failureNotifications++;
        Check(pump.Pump(1) == 0 && pump.State == AvatarAudioOutputState.Faulted,
            "non-finite DSP clock faults output rather than fabricating a timestamp");
        Check(failureNotifications == 1,
            "fault notifies the owner so dependent facial scheduling can be reset");
        Check(sink.Cancelled == 1 && !string.IsNullOrEmpty(pump.LastError),
            "fault cancels active utterance and records a bounded diagnostic");
        Check(!pump.TryEnqueue(OutputPacket("session-A", "stream-A", "utterance-A", 1)),
            "faulted pump rejects late output");
        Pass(nameof(OutputPumpFailsClosedOnInvalidPlaybackClock));
    }

    private static void OutputPumpFailsClosedWhenSinkThrows()
    {
        var sink = new FakePlaybackSink { ThrowOnSchedule = true };
        var pump = new AvatarRealtimeAudioOutputPump(sink, 4, 4096);
        Check(pump.BeginUtterance("session-throw", "stream-throw", "utterance-throw"),
            "throwing sink session begins");
        Check(pump.TryEnqueue(OutputPacket("session-throw", "stream-throw", "utterance-throw", 0)),
            "valid packet enters output queue");
        int failures = 0;
        pump.PlaybackFailed += () => failures++;
        Check(pump.Pump(1) == 0 && pump.State == AvatarAudioOutputState.Faulted,
            "sink exception faults the output pump");
        Check(failures == 1 && sink.Cancelled == 1,
            "sink exception notifies owner and attempts utterance cancellation");
        Check(!pump.TryEnqueue(OutputPacket("session-throw", "stream-throw", "utterance-throw", 1)),
            "faulted pump rejects subsequent packets");
        Pass(nameof(OutputPumpFailsClosedWhenSinkThrows));
    }

    private static void OutputPumpCancelsIfTimelineSubscriberThrows()
    {
        var sink = new FakePlaybackSink();
        var pump = new AvatarRealtimeAudioOutputPump(sink, 4, 4096);
        Check(pump.BeginUtterance("session-subscriber", "stream-subscriber", "utterance-subscriber"),
            "subscriber failure session begins");
        Check(pump.TryEnqueue(OutputPacket("session-subscriber", "stream-subscriber", "utterance-subscriber", 0)),
            "valid packet enters output queue");
        int failures = 0;
        pump.ChunkScheduled += (_, _) => throw new InvalidOperationException("fake timeline failure");
        pump.PlaybackFailed += () => failures++;
        Check(pump.Pump(1) == 1 && pump.State == AvatarAudioOutputState.Faulted,
            "timeline subscriber exception faults the pump after scheduling");
        Check(sink.Cancelled == 1 && failures == 1,
            "subscriber failure cancels already scheduled utterance and notifies owner");
        Pass(nameof(OutputPumpCancelsIfTimelineSubscriberThrows));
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


    private static void OutputCancellationStopsScheduledAudioAndRejectsOldGeneration()
    {
        var sink = new FakePlaybackSink();
        var pump = new AvatarRealtimeAudioOutputPump(sink, 4, 4096);
        Check(pump.BeginUtterance("session-device", "stream-before", "utterance-before"),
            "device-reset test utterance begins");
        Check(pump.TryEnqueue(OutputPacket("session-device", "stream-before", "utterance-before", 0)) &&
              pump.TryEnqueue(OutputPacket("session-device", "stream-before", "utterance-before", 1)),
            "current and queued future audio chunks enter the pump");
        Check(pump.Pump(1) == 1 && sink.Scheduled == 1,
            "first audio chunk is already scheduled before device reset");
        pump.CancelUtterance();
        pump.CancelUtterance();
        Check(sink.Cancelled == 1 && pump.State == AvatarAudioOutputState.Closed,
            "reset cancels the already scheduled utterance exactly once");
        Check(pump.Pump(4) == 0 && sink.Scheduled == 1,
            "queued audio from the cancelled utterance is never scheduled");

        Check(pump.BeginUtterance("session-device", "stream-after", "utterance-after"),
            "output pump accepts a fresh utterance after reset");
        Check(!pump.TryEnqueue(OutputPacket("session-device", "stream-before", "utterance-before", 2)),
            "late packet from the previous output generation is rejected");
        Check(pump.TryEnqueue(OutputPacket("session-device", "stream-after", "utterance-after", 0)) &&
              pump.Pump(1) == 1 && sink.Scheduled == 2,
            "new-generation audio schedules normally after reset");
        Pass(nameof(OutputCancellationStopsScheduledAudioAndRejectsOldGeneration));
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


    private static AvatarRealtimeAudioPacket PcmPacket(
        AvatarAudioCodec codec, AvatarAudioSampleFormat format, byte[] bytes,
        int sampleRate, int durationMs, AvatarAudioDirection direction = AvatarAudioDirection.Output)
    {
        Check(AvatarRealtimeAudioPacket.TryCreate(
            "decode-session", "decode-stream", direction == AvatarAudioDirection.Output ? "decode-utterance" : null,
            0, direction, codec, format, sampleRate, 1, durationMs, bytes, 4096, out var packet),
            "decoder test packet should satisfy transport validation");
        return packet;
    }

    private static void Pcm16DecodesLittleEndianToNormalizedFloat()
    {
        var bytes = new byte[32];
        short[] source = { short.MinValue, -16384, -1, 0, 1, 16384, 30000, short.MaxValue,
                           -32768, 1234, -2345, 2222, 7777, -7777, 42, -42 };
        for (int i = 0; i < source.Length; i++)
        {
            bytes[i * 2] = (byte)(source[i] & 0xff);
            bytes[i * 2 + 1] = (byte)((source[i] >> 8) & 0xff);
        }

        Check(AvatarPcmAudioDecoder.TryDecode(
            PcmPacket(AvatarAudioCodec.Pcm16, AvatarAudioSampleFormat.Signed16, bytes, 8000, 2),
            out var decoded, out var error), "PCM16 decodes: " + error);
        Check(decoded.Length == source.Length, "decoded PCM16 sample count matches");
        for (int i = 0; i < source.Length; i++)
            Check(Math.Abs(decoded[i] - source[i] / 32768f) < 0.000001f,
                "PCM16 sample normalization and signed little-endian conversion are exact");
        Pass(nameof(Pcm16DecodesLittleEndianToNormalizedFloat));
    }

    private static void PcmFloat32ClampsAndRejectsNonFiniteSamples()
    {
        byte[] Encode(params float[] values)
        {
            var bytes = new byte[values.Length * 4];
            for (int i = 0; i < values.Length; i++)
            {
                var union = new FloatBitsForTest { Value = values[i] };
                int bits = union.Bits;
                bytes[i * 4] = (byte)bits;
                bytes[i * 4 + 1] = (byte)(bits >> 8);
                bytes[i * 4 + 2] = (byte)(bits >> 16);
                bytes[i * 4 + 3] = (byte)(bits >> 24);
            }
            return bytes;
        }

        var valid = PcmPacket(AvatarAudioCodec.PcmFloat32, AvatarAudioSampleFormat.Float32,
            Encode(0.5f, -0.5f, 2f, -2f, 0f, 1f, -1f, 0.25f), 8000, 1);
        Check(AvatarPcmAudioDecoder.TryDecode(valid, out var decoded, out var error),
            "finite float PCM decodes: " + error);
        Check(decoded[0] == 0.5f && decoded[1] == -0.5f &&
              decoded[2] == 1f && decoded[3] == -1f,
            "float PCM is clipped to the normalized playback range");

        var invalid = PcmPacket(AvatarAudioCodec.PcmFloat32, AvatarAudioSampleFormat.Float32,
            Encode(0f, 0f, 0f, 0f, float.NaN, 0f, 0f, 0f), 8000, 1);
        Check(!AvatarPcmAudioDecoder.TryDecode(invalid, out var rejected, out _)
              && rejected == null, "non-finite float PCM rejects the entire chunk atomically");
        Pass(nameof(PcmFloat32ClampsAndRejectsNonFiniteSamples));
    }

    [System.Runtime.InteropServices.StructLayout(System.Runtime.InteropServices.LayoutKind.Explicit)]
    private struct FloatBitsForTest
    {
        [System.Runtime.InteropServices.FieldOffset(0)] public int Bits;
        [System.Runtime.InteropServices.FieldOffset(0)] public float Value;
    }

    private static void PcmDecoderRejectsUnsupportedDirectionCodecAndOversize()
    {
        var input = PcmPacket(AvatarAudioCodec.Pcm16, AvatarAudioSampleFormat.Signed16,
            new byte[32], 8000, 2, AvatarAudioDirection.Input);
        Check(!AvatarPcmAudioDecoder.TryDecode(input, out _, out _),
            "input-direction audio cannot enter output decoder");

        Check(AvatarRealtimeAudioPacket.TryCreate(
            "decode-session", "opus-stream", "decode-utterance", 0, AvatarAudioDirection.Output,
            AvatarAudioCodec.Opus, AvatarAudioSampleFormat.Encoded, 16000, 1, 20,
            new byte[] { 1, 2, 3 }, 64, out var opus), "valid opaque Opus packet is transportable");
        Check(!AvatarPcmAudioDecoder.TryDecode(opus, out _, out var opusError)
              && opusError.Contains("Opus"), "Opus is never misinterpreted as PCM");

        var pcm = PcmPacket(AvatarAudioCodec.Pcm16, AvatarAudioSampleFormat.Signed16,
            new byte[32], 8000, 2);
        Check(!AvatarPcmAudioDecoder.TryDecode(pcm, out var oversized, out _, 8)
              && oversized == null, "decoded sample ceiling is enforced before allocation");
        Pass(nameof(PcmDecoderRejectsUnsupportedDirectionCodecAndOversize));
    }

    public static int Main()
    {
        SessionAndStreamIdentityAreIsolated();
        DurationBudgetIsAtomic();
        ConcurrentProducersRespectHardBounds();
        OutputPumpUsesSinkDspClockAndBounds();
        OutputPumpRejectsOverlappingOrOutOfOrderDspChunks();
        OutputPumpFailsClosedOnInvalidPlaybackClock();
        OutputPumpFailsClosedWhenSinkThrows();
        OutputPumpCancelsIfTimelineSubscriberThrows();
        OutputCancellationIsIdempotentAndRejectsLateChunks();
        OutputCancellationStopsScheduledAudioAndRejectsOldGeneration();
        OutputTeardownSurvivesSinkExceptions();
        Pcm16DecodesLittleEndianToNormalizedFloat();
        PcmFloat32ClampsAndRejectsNonFiniteSamples();
        PcmDecoderRejectsUnsupportedDirectionCodecAndOversize();
        Console.WriteLine($"RESULT: {passed} realtime audio packet-buffer stress tests passed.");
        return 0;
    }
}
