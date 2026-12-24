# ContentRequest lifecycle regression tests

This project compiles the production `ContentRequest.cs` file directly into a .NET 8 console test harness. It does not copy or reimplement the state machine.

## Run locally

From the repository root:

```sh
dotnet run --configuration Release --project tests/content-request-lifecycle/ContentRequest.Lifecycle.Tests.csproj
```

The process exits non-zero if any assertion fails. GitHub Actions runs the same command in `.github/workflows/content-request-lifecycle-tests.yml`.

## Covered behavior

The nine checks cover:

1. A cancelled consumer does not receive its completion callback.
2. An active consumer receives a successful result once.
3. An active consumer receives a failure result and its error.
4. Duplicate completion is rejected.
5. Cancellation cannot overwrite an already completed request.
6. Independent consumers retain independent cancellation state.
7. A throwing callback does not reopen a terminal request.
8. Cancellation racing completion leaves exactly one terminal winner (2,000 iterations).
9. Two concurrent completion attempts invoke exactly one callback (2,000 iterations).

## Explicit test boundary

These tests validate the thread-safe state machine only. They do **not** run Unity, Addressables, MonoBehaviour coroutines, socket lifecycle handlers, scene loading, or Android storage APIs. Those integration behaviors remain separate acceptance gates and must be tested in the Unity Editor and on supported Android devices before release.
