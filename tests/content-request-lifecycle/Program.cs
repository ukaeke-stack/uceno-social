using System.Threading;
using System.Threading.Tasks;
using UCENO.VirtualWorld;

var passed = 0;
void Check(string name, Action assertion)
{
    try { assertion(); passed++; Console.WriteLine("PASS " + name); }
    catch (Exception error) { Console.Error.WriteLine("FAIL " + name + ": " + error.Message); Environment.ExitCode = 1; }
}

Check("cancel suppresses only its own completion callback", () =>
{
    var request = new ContentRequest();
    var called = false;
    request.Cancel();
    if (!request.IsCancelled) throw new Exception("cancel state was not observable");
    if (request.TryComplete((_, _) => called = true, true, null!)) throw new Exception("cancelled request completed");
    if (called) throw new Exception("cancelled callback ran");
});

Check("active request forwards success result once", () =>
{
    var request = new ContentRequest();
    var calls = 0;
    if (!request.TryComplete((ok, error) => { if (!ok || error != null) throw new Exception("wrong success result"); calls++; }, true, null!))
        throw new Exception("first completion was rejected");
    if (calls != 1 || request.IsCancelled) throw new Exception("invalid completed state");
});

Check("active request forwards failure and error", () =>
{
    var request = new ContentRequest();
    const string expected = "network unavailable";
    if (!request.TryComplete((ok, error) => { if (ok || error != expected) throw new Exception("failure payload changed"); }, false, expected))
        throw new Exception("failure completion was rejected");
});

Check("duplicate completion is rejected", () =>
{
    var request = new ContentRequest();
    var calls = 0;
    request.TryComplete((_, _) => calls++, true, null!);
    if (request.TryComplete((_, _) => calls++, true, null!)) throw new Exception("duplicate completion accepted");
    if (calls != 1) throw new Exception("callback was not exactly once");
});

Check("cancellation after completion cannot rewrite terminal state", () =>
{
    var request = new ContentRequest();
    request.TryComplete(null!, true, null!);
    request.Cancel();
    if (request.IsCancelled) throw new Exception("completed request changed to cancelled");
});

Check("cancellation and completion remain independent across coalesced consumers", () =>
{
    var cancelled = new ContentRequest();
    var active = new ContentRequest();
    var cancelledCalls = 0;
    var activeCalls = 0;
    cancelled.Cancel();
    var cancelledResult = cancelled.TryComplete((_, _) => cancelledCalls++, true, null!);
    var activeResult = active.TryComplete((_, _) => activeCalls++, true, null!);
    if (cancelledResult || cancelledCalls != 0) throw new Exception("cancelled consumer was notified");
    if (!activeResult || activeCalls != 1) throw new Exception("active consumer did not complete");
});

Check("throwing callback leaves request terminal and cannot be replayed", () =>
{
    var request = new ContentRequest();
    try { request.TryComplete((_, _) => throw new InvalidOperationException("consumer failure"), true, null!); }
    catch (InvalidOperationException) { }
    if (request.TryComplete(null!, true, null!)) throw new Exception("callback failure reopened request");
});

Check("cancellation and completion race has exactly one terminal winner", () =>
{
    const int iterations = 2000;
    for (var i = 0; i < iterations; i++)
    {
        var request = new ContentRequest();
        using var start = new ManualResetEventSlim(false);
        var callbackCalls = 0;
        var completionWon = false;
        var cancelTask = Task.Run(() => { start.Wait(); request.Cancel(); });
        var completeTask = Task.Run(() =>
        {
            start.Wait();
            completionWon = request.TryComplete((_, _) => Interlocked.Increment(ref callbackCalls), true, null!);
        });
        start.Set();
        Task.WaitAll(cancelTask, completeTask);

        if (request.IsCancelled == completionWon)
            throw new Exception("race did not leave exactly one terminal state");
        if (callbackCalls != (completionWon ? 1 : 0))
            throw new Exception("callback count did not match the winning transition");
    }
});

Check("concurrent duplicate completions invoke exactly one callback", () =>
{
    const int iterations = 2000;
    for (var i = 0; i < iterations; i++)
    {
        var request = new ContentRequest();
        using var start = new ManualResetEventSlim(false);
        var callbackCalls = 0;
        var first = Task.Run(() =>
        {
            start.Wait();
            return request.TryComplete((_, _) => Interlocked.Increment(ref callbackCalls), true, null!);
        });
        var second = Task.Run(() =>
        {
            start.Wait();
            return request.TryComplete((_, _) => Interlocked.Increment(ref callbackCalls), true, null!);
        });
        start.Set();
        Task.WaitAll(first, second);
        if (first.Result == second.Result || callbackCalls != 1 || request.IsCancelled)
            throw new Exception("concurrent completion was not exactly once");
    }
});


Check("shared waiter group fans one result out to every registered consumer", () =>
{
    var group = new SharedContentRequestGroup();
    var first = 0;
    var second = 0;
    group.Add((ok, error) => { if (!ok || error != null) throw new Exception("first waiter received wrong result"); first++; });
    group.Add((ok, error) => { if (!ok || error != null) throw new Exception("second waiter received wrong result"); second++; });
    if (!group.Complete(true, null!)) throw new Exception("first group completion was rejected");
    if (first != 1 || second != 1 || !group.IsCompleted) throw new Exception("waiter fan-out was incomplete");
});

Check("shared waiter group respects per-consumer cancellation", () =>
{
    var group = new SharedContentRequestGroup();
    var cancelled = new ContentRequest();
    var active = new ContentRequest();
    var cancelledCalls = 0;
    var activeCalls = 0;
    group.Add((ok, error) => cancelled.TryComplete((_, _) => cancelledCalls++, ok, error));
    group.Add((ok, error) => active.TryComplete((_, _) => activeCalls++, ok, error));
    cancelled.Cancel();
    group.Complete(true, null!);
    if (cancelledCalls != 0 || activeCalls != 1) throw new Exception("one consumer's cancellation affected shared fan-out");
});

Check("throwing shared waiter does not block later consumers", () =>
{
    var group = new SharedContentRequestGroup();
    var reported = 0;
    var laterCalls = 0;
    group.Add((_, _) => throw new InvalidOperationException("waiter failed"));
    group.Add((_, _) => laterCalls++);
    group.Complete(true, null!, _ => reported++);
    if (reported != 1 || laterCalls != 1) throw new Exception("callback failure interrupted fan-out");
});

Check("shared waiter group rejects duplicate completion and safely serves late subscribers", () =>
{
    var group = new SharedContentRequestGroup();
    var calls = 0;
    group.Add((ok, error) => { if (!ok || error != null) throw new Exception("late waiter result changed"); calls++; });
    if (!group.Complete(true, null!)) throw new Exception("initial completion failed");
    if (group.Complete(false, "late failure")) throw new Exception("duplicate completion accepted");
    group.Add((ok, error) => { if (!ok || error != null) throw new Exception("late subscriber received wrong cached result"); calls++; });
    if (calls != 2) throw new Exception("late subscriber was not completed exactly once");
});


Check("late throwing waiter is reported without reopening completion", () =>
{
    var group = new SharedContentRequestGroup();
    var reported = 0;
    if (!group.Complete(true, null!, _ => reported++)) throw new Exception("initial completion failed");
    group.Add((_, _) => throw new InvalidOperationException("late waiter failed"));
    if (reported != 1 || !group.IsCompleted) throw new Exception("late callback failure was not isolated and reported");
});


Check("reentrant waiter registration receives the terminal result exactly once", () =>
{
    var group = new SharedContentRequestGroup();
    var originalCalls = 0;
    var reentrantCalls = 0;
    var duplicateCompletionAccepted = false;
    group.Add((ok, error) =>
    {
        if (!ok || error != null) throw new Exception("original waiter received wrong result");
        originalCalls++;
        group.Add((lateOk, lateError) =>
        {
            if (!lateOk || lateError != null) throw new Exception("reentrant waiter received wrong result");
            reentrantCalls++;
        });
        duplicateCompletionAccepted = group.Complete(false, "duplicate");
    });
    if (!group.Complete(true, null!)) throw new Exception("initial completion failed");
    if (originalCalls != 1 || reentrantCalls != 1 || duplicateCompletionAccepted)
        throw new Exception("reentrant registration or duplicate completion was not handled exactly once");
});

Check("throwing callback error reporter cannot interrupt remaining shared waiters", () =>
{
    var group = new SharedContentRequestGroup();
    var laterCalls = 0;
    group.Add((_, _) => throw new InvalidOperationException("consumer callback failed"));
    group.Add((_, _) => laterCalls++);
    group.Complete(true, null!, _ => throw new InvalidOperationException("error reporter failed"));
    if (laterCalls != 1) throw new Exception("error reporter failure interrupted waiter fan-out");
});


Check("cancelling a consumer unregisters its waiter before shared completion", () =>
{
    var group = new SharedContentRequestGroup();
    var request = new ContentRequest();
    var calls = 0;
    request.SetCancellation(group.Add((ok, error) =>
        request.TryComplete((_, _) => calls++, ok, error)));
    if (group.PendingWaiterCount != 1) throw new Exception("waiter was not registered");
    request.Cancel();
    if (group.PendingWaiterCount != 0) throw new Exception("cancelled waiter remained retained");
    group.Complete(true, null!);
    if (calls != 0) throw new Exception("cancelled waiter was invoked");
});

Check("completion and waiter unregistration are safe under concurrent races", () =>
{
    const int iterations = 2000;
    for (var i = 0; i < iterations; i++)
    {
        var group = new SharedContentRequestGroup();
        var request = new ContentRequest();
        var calls = 0;
        request.SetCancellation(group.Add((ok, error) =>
            request.TryComplete((_, _) => Interlocked.Increment(ref calls), ok, error)));
        using var start = new ManualResetEventSlim(false);
        var cancel = Task.Run(() => { start.Wait(); request.Cancel(); });
        var complete = Task.Run(() => { start.Wait(); group.Complete(true, null!); });
        start.Set();
        Task.WaitAll(cancel, complete);
        if (calls > 1 || group.PendingWaiterCount != 0)
            throw new Exception("waiter was duplicated or retained after terminal race");
    }
});

Console.WriteLine($"Content delivery lifecycle tests: {passed}/18 passed.");
if (passed != 18) Environment.ExitCode = 1;