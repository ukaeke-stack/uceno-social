using System;
using System.Collections.Concurrent;
using System.Threading;
using UnityEngine;

namespace UCENO.VirtualWorld
{
    /// <summary>
    /// Main-thread owner that connects provider packet ingress, the bounded output
    /// pump and the Unity DSP playback sink. Provider callbacks may call
    /// SubmitOutputPacket from worker threads; lifecycle methods remain main-thread only.
    /// </summary>
    [DisallowMultipleComponent]
    public sealed class AvatarRealtimeAudioOutputDriver : MonoBehaviour
    {
        private const int MaxPendingProviderPackets = 64;
        private const int MaxIngressPacketsPerFrame = 32;
        private const int MaxScheduledPacketsPerFrame = 8;

        [SerializeField] private AvatarRealtimeAudioUnitySink playbackSink;
        [SerializeField, Min(1)] private int maxQueuedPackets = 32;
        [SerializeField, Min(1024)] private int maxQueuedBytes = 65536;
        [SerializeField, Min(20)] private int maxQueuedDurationMilliseconds = 400;

        private struct PendingPacket
        {
            public AvatarRealtimeAudioPacket Packet;
            public int Generation;
        }

        private readonly ConcurrentQueue<PendingPacket> providerIngress =
            new ConcurrentQueue<PendingPacket>();
        private AvatarRealtimeAudioOutputPump pump;
        private int pendingCount;
        private int generation;
        private bool ready;

        public event Action<AvatarRealtimeAudioPacket, double> ChunkScheduled;

        private void Awake()
        {
            if (playbackSink == null)
                playbackSink = GetComponent<AvatarRealtimeAudioUnitySink>();

            if (playbackSink == null)
            {
                Debug.LogError("UCENO realtime audio output requires AvatarRealtimeAudioUnitySink.", this);
                enabled = false;
                return;
            }

            pump = new AvatarRealtimeAudioOutputPump(
                playbackSink, maxQueuedPackets, maxQueuedBytes, maxQueuedDurationMilliseconds);
            pump.ChunkScheduled += ForwardChunkScheduled;
            ready = true;
        }

        /// <summary>
        /// Main-thread lifecycle call after the provider accepts an assistant utterance.
        /// Use unique session/stream/utterance identifiers for every active generation.
        /// </summary>
        public bool BeginUtterance(string sessionId, string streamId, string utteranceId)
        {
            if (!ready) return false;
            Interlocked.Increment(ref generation);
            ClearProviderIngress();
            return pump.BeginUtterance(sessionId, streamId, utteranceId);
        }

        /// <summary>
        /// Thread-safe bounded provider ingress. It does not call Unity APIs.
        /// The packet is validated against the active pump identity on the main thread.
        /// </summary>
        public bool SubmitOutputPacket(AvatarRealtimeAudioPacket packet)
        {
            if (!ready || packet == null) return false;

            int count = Interlocked.Increment(ref pendingCount);
            if (count > MaxPendingProviderPackets)
            {
                Interlocked.Decrement(ref pendingCount);
                return false;
            }

            providerIngress.Enqueue(new PendingPacket
            {
                Packet = packet,
                Generation = Volatile.Read(ref generation)
            });
            return true;
        }

        public void CancelUtterance()
        {
            if (!ready) return;
            Interlocked.Increment(ref generation);
            ClearProviderIngress();
            pump.CancelUtterance();
        }

        public void CloseSession()
        {
            if (!ready) return;
            Interlocked.Increment(ref generation);
            ClearProviderIngress();
            pump.CloseSession();
        }

        private void Update()
        {
            if (!ready) return;

            int drained = 0;
            while (drained < MaxIngressPacketsPerFrame &&
                   providerIngress.TryDequeue(out PendingPacket pending))
            {
                Interlocked.Decrement(ref pendingCount);
                drained++;
                if (pending.Generation != Volatile.Read(ref generation))
                    continue;
                pump.TryEnqueue(pending.Packet);
            }

            pump.Pump(MaxScheduledPacketsPerFrame);
        }

        private void ForwardChunkScheduled(AvatarRealtimeAudioPacket packet, double dspStart)
        {
            ChunkScheduled?.Invoke(packet, dspStart);
        }

        private void ClearProviderIngress()
        {
            while (providerIngress.TryDequeue(out _))
                Interlocked.Decrement(ref pendingCount);
        }

        private void OnDisable()
        {
            if (!ready) return;
            Interlocked.Increment(ref generation);
            ClearProviderIngress();
            pump.CloseSession();
        }

        private void OnDestroy()
        {
            if (pump != null)
                pump.ChunkScheduled -= ForwardChunkScheduled;
        }
    }
}
