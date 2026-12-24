using System;
using System.Threading;

namespace UCENO.VirtualWorld
{
    /// <summary>
    /// Tracks one consumer's interest in a shared content operation.
    /// Cancellation and completion are mutually exclusive terminal transitions.
    /// This type deliberately has no Unity dependency so its state machine can be
    /// exercised by the repository's standalone C# regression tests.
    /// </summary>
    public sealed class ContentRequest
    {
        private const int Active = 0;
        private const int Cancelled = 1;
        private const int Completed = 2;
        private int state = Active;

        public bool IsCancelled => Volatile.Read(ref state) == Cancelled;

        public void Cancel()
        {
            Interlocked.CompareExchange(ref state, Cancelled, Active);
        }

        /// <summary>
        /// Claims completion exactly once. A cancellation that wins first
        /// suppresses this consumer's callback without affecting shared work.
        /// </summary>
        public bool TryComplete(Action<bool, string> completed, bool succeeded, string error)
        {
            if (Interlocked.CompareExchange(ref state, Completed, Active) != Active)
                return false;

            completed?.Invoke(succeeded, error);
            return true;
        }
    }
}