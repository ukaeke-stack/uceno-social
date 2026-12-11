using System;
using System.Collections.Concurrent;
using System.Threading;
using UnityEngine;

namespace UCENO.VirtualWorld
{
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
        private readonly object ingressGate = new object();
        private AvatarRealtimeAudioOutputPump pump;
        private int pendingCount;
        private int generation;
        private int acceptingIngress;
        private bool ready;

        public event Action<AvatarRealtimeAudioPacket, double> ChunkScheduled;
        public event Action PlaybackFailed;

        /// <summary>Capture after BeginUtterance and pass back on every provider callback.</summary>
        public int IngressGeneration => Volatile.Read(ref generation);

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
            pump.PlaybackFailed += ForwardPlaybackFailed;
            ready = true;
            Volatile.Write(ref acceptingIngress, 1);
        }

        public bool BeginUtterance(string sessionId, string streamId, string utteranceId)
        {
            if (!ready || !pump.BeginUtterance(sessionId, streamId, utteranceId))
                return false;

            lock (ingressGate)
            {
                Interlocked.Increment(ref generation);
                ClearProviderIngressLocked();
                return true;
            }
        }

        /// <summary>Thread-safe provider ingress; Unity APIs are only touched from Update.</summary>
        public bool SubmitOutputPacket(AvatarRealtimeAudioPacket packet, int expectedGeneration)
        {
            if (packet == null) return false;
            lock (ingressGate)
            {
                if (Volatile.Read(ref acceptingIngress) != 1 ||
                    expectedGeneration != Volatile.Read(ref generation))
                    return false;

                int count = Interlocked.Increment(ref pendingCount);
                if (count > MaxPendingProviderPackets)
                {
                    Interlocked.Decrement(ref pendingCount);
                    return false;
                }

                providerIngress.Enqueue(new PendingPacket
                {
                    Packet = packet,
                    Generation = expectedGeneration
                });
                return true;
            }
        }

        public void CancelUtterance()
        {
            if (!ready) return;
            lock (ingressGate)
            {
                Interlocked.Increment(ref generation);
                ClearProviderIngressLocked();
            }
            pump.CancelUtterance();
        }

        public void CloseSession()
        {
            if (!ready) return;
            lock (ingressGate)
            {
                Interlocked.Increment(ref generation);
                ClearProviderIngressLocked();
            }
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
                if (pending.Generation != Volatile.Read(ref generation)) continue;
                pump.TryEnqueue(pending.Packet);
            }
            pump.Pump(MaxScheduledPacketsPerFrame);
        }

        private void ForwardChunkScheduled(AvatarRealtimeAudioPacket packet, double dspStart)
        {
            ChunkScheduled?.Invoke(packet, dspStart);
        }

        private void ForwardPlaybackFailed()
        {
            PlaybackFailed?.Invoke();
        }

        private void ClearProviderIngressLocked()
        {
            while (providerIngress.TryDequeue(out _))
                Interlocked.Decrement(ref pendingCount);
        }

        private void OnEnable()
        {
            if (ready) Volatile.Write(ref acceptingIngress, 1);
        }

        private void OnDisable()
        {
            Volatile.Write(ref acceptingIngress, 0);
            if (!ready) return;
            lock (ingressGate)
            {
                Interlocked.Increment(ref generation);
                ClearProviderIngressLocked();
            }
            pump.CloseSession();
        }

        private void OnDestroy()
        {
            if (pump != null)
            {
                pump.ChunkScheduled -= ForwardChunkScheduled;
                pump.PlaybackFailed -= ForwardPlaybackFailed;
            }
        }
    }
}
