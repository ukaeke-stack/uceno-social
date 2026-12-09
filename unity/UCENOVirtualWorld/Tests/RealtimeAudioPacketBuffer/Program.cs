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

    public static int Main()
    {
        SessionAndStreamIdentityAreIsolated();
        DurationBudgetIsAtomic();
        ConcurrentProducersRespectHardBounds();
        Console.WriteLine($"RESULT: {passed} realtime audio packet-buffer stress tests passed.");
        return 0;
    }
}
