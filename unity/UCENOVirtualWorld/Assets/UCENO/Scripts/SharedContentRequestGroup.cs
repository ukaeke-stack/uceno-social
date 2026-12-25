using System;
using System.Collections.Generic;

namespace UCENO.VirtualWorld
{
    /// <summary>
    /// Owns callback fan-out for one shared content operation. A consumer can
    /// unregister its waiter without cancelling the shared Addressables operation.
    /// </summary>
    public sealed class SharedContentRequestGroup
    {
        private sealed class Waiter
        {
            public long Id;
            public Action<bool, string> Callback;
        }

        private readonly object sync = new object();
        private readonly List<Waiter> waiters = new List<Waiter>();
        private long nextId;
        private bool completed;
        private bool succeeded;
        private string error;
        private Action<Exception> callbackErrorHandler;

        public bool IsCompleted { get { lock (sync) return completed; } }
        public int PendingWaiterCount { get { lock (sync) return waiters.Count; } }

        public Action Add(Action<bool, string> waiter)
        {
            if (waiter == null) return () => { };
            long id;
            bool invokeNow;
            bool result;
            string message;
            Action<Exception> reporter;
            lock (sync)
            {
                invokeNow = completed;
                result = succeeded;
                message = error;
                reporter = callbackErrorHandler;
                if (invokeNow) id = 0;
                else
                {
                    id = ++nextId;
                    waiters.Add(new Waiter { Id = id, Callback = waiter });
                }
            }

            if (invokeNow) InvokeSafely(waiter, result, message, reporter);
            return () => Remove(id);
        }

        private void Remove(long id)
        {
            if (id == 0) return;
            lock (sync)
            {
                if (completed) return;
                waiters.RemoveAll(item => item.Id == id);
            }
        }

        public bool Complete(bool result, string message, Action<Exception> onCallbackError = null)
        {
            Waiter[] pending;
            lock (sync)
            {
                if (completed) return false;
                completed = true;
                succeeded = result;
                error = message;
                callbackErrorHandler = onCallbackError;
                pending = waiters.ToArray();
                waiters.Clear();
            }

            foreach (var waiter in pending)
                InvokeSafely(waiter.Callback, result, message, onCallbackError);
            return true;
        }

        private static void InvokeSafely(
            Action<bool, string> waiter,
            bool result,
            string message,
            Action<Exception> onCallbackError)
        {
            try { waiter(result, message); }
            catch (Exception exception)
            {
                try { onCallbackError?.Invoke(exception); }
                catch { /* A reporter must not interrupt delivery to other waiters. */ }
            }
        }
    }
}