using System;
using System.Threading;

namespace UCENO.VirtualWorld
{
    /// <summary>
    /// Tracks one consumer's interest in a shared content operation.
    /// Cancellation and completion are mutually exclusive terminal transitions.
    /// </summary>
    public sealed class ContentRequest
    {
        private const int Active = 0;
        private const int Cancelled = 1;
        private const int Completed = 2;
        private readonly object cancellationSync = new object();
        private int state = Active;
        private Action unregister;

        public bool IsCancelled => Volatile.Read(ref state) == Cancelled;

        /// <summary>Attach removal of this consumer's shared waiter.</summary>
        public void SetCancellation(Action removeWaiter)
        {
            bool removeImmediately;
            lock (cancellationSync)
            {
                removeImmediately = state == Cancelled;
                if (state == Active) unregister = removeWaiter;
            }
            if (removeImmediately) removeWaiter?.Invoke();
        }

        public void Cancel()
        {
            if (Interlocked.CompareExchange(ref state, Cancelled, Active) != Active)
                return;
            Action remove;
            lock (cancellationSync)
            {
                remove = unregister;
                unregister = null;
            }
            remove?.Invoke();
        }

        public bool TryComplete(Action<bool, string> completed, bool succeeded, string error)
        {
            if (Interlocked.CompareExchange(ref state, Completed, Active) != Active)
                return false;
            lock (cancellationSync) unregister = null;
            completed?.Invoke(succeeded, error);
            return true;
        }
    }
}