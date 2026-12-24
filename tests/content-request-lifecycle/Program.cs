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

Console.WriteLine($"ContentRequest regression tests: {passed}/7 passed.");
if (passed != 7) Environment.ExitCode = 1;