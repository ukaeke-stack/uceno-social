using System;
using System.Collections.Generic;

namespace UCENO.VirtualWorld
{
    /// <summary>
    /// Owns callback fan-out for one shared content operation. Individual consumer
    /// cancellation remains the responsibility of each callback's ContentRequest.
    /// Completion is terminal and each registered waiter is invoked at most once.
    /// </summary>
    public sealed class SharedContentRequestGroup
    {
        private readonly List<Action<bool, string>> waiters = new List<Action<bool, string>>();
        private bool completed;
        private bool succeeded;
        private string error;
        private Action<Exception> callbackErrorHandler;

        public bool IsCompleted => completed;

        public void Add(Action<bool, string> waiter)
        {
            if (waiter == null) return;
            if (completed)
            {
                InvokeSafely(waiter, succeeded, error, callbackErrorHandler);
                return;
            }
            waiters.Add(waiter);
        }

        public bool Complete(bool result, string message, Action<Exception> onCallbackError = null)
        {
            if (completed) return false;

            completed = true;
            succeeded = result;
            error = message;
            callbackErrorHandler = onCallbackError;
            var pending = waiters.ToArray();
            waiters.Clear();

            foreach (var waiter in pending)
                InvokeSafely(waiter, result, message, onCallbackError);

            return true;
        }

        private static void InvokeSafely(
            Action<bool, string> waiter,
            bool result,
            string message,
            Action<Exception> onCallbackError)
        {
            try
            {
                waiter(result, message);
            }
            catch (Exception exception)
            {
                try { onCallbackError?.Invoke(exception); }
                catch { /* An error reporter must not break remaining waiter delivery. */ }
            }
        }
    }
}