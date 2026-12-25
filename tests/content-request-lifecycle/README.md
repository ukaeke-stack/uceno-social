# ContentRequest lifecycle regression tests

This project compiles the production `ContentRequest.cs` and `SharedContentRequestGroup.cs` files directly into a .NET 8 console test harness. It does not copy or reimplement either production component.

## Run locally

From the repository root:

```sh
dotnet run --configuration Release --project tests/content-request-lifecycle/ContentRequest.Lifecycle.Tests.csproj
```

The process exits non-zero if any assertion fails. GitHub Actions runs the same command in `.github/workflows/content-request-lifecycle-tests.yml`.

## Covered behavior

The eighteen checks cover:

1. A cancelled consumer does not receive its completion callback.
2. An active consumer receives a successful result once.
3. An active consumer receives a failure result and its error.
4. Duplicate completion is rejected.
5. Cancellation cannot overwrite an already completed request.
6. Independent consumers retain independent cancellation state.
7. A throwing callback does not reopen a terminal request.
8. Cancellation racing completion leaves exactly one terminal winner (2,000 iterations).
9. Two concurrent completion attempts invoke exactly one callback (2,000 iterations).
10. The shared waiter group fans one result out to every registered consumer.
11. Per-consumer cancellation suppresses only the cancelled consumer during shared fan-out.
12. A throwing waiter does not prevent later consumers from receiving the result.
13. Duplicate group completion is rejected, and late subscribers receive the stored terminal result.
14. Exceptions from late subscribers are reported without reopening completion.
15. A waiter can register another waiter during completion; the re-entrant waiter receives the terminal result once.
16. A throwing callback-error reporter cannot interrupt delivery to later waiters.
17. Cancelling a consumer unregisters its waiter before shared completion.
18. Concurrent completion and waiter-unregistration races leave no retained or duplicate waiter.

## Explicit test boundary

These tests validate the production request state machine and the extracted shared-waiter fan-out component. They do not run Unity, Addressables, MonoBehaviour coroutines, socket lifecycle handlers, scene loading, or Android storage APIs. Those integration behaviours remain separate acceptance gates and must be tested in the Unity Editor and on supported Android devices before release.
