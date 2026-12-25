# UCENO Addressables preload cancellation acceptance

Status: engineering acceptance specification  
Related change: PR #129 — per-consumer cancellation for shared preloads

## Contract

A non-resident `EnsureContent` request represents one consumer's interest in a shared Addressables preload. Cancelling that request suppresses only that consumer's completion callback. It must not cancel the shared Addressables operation, invalidate another consumer's waiter, or prevent successfully downloaded content from entering the persistent cache.

This contract is deliberately narrower than cancelling an Addressables operation. `AcquireContent` is a residency-lease operation and remains governed by its existing acquire/release and stale-transition rules. District transitions must continue to reject stale generations/nonces and release a lease acquired for an obsolete transition.

## Required deterministic cases

| Case | Setup and action | Required result |
|---|---|---|
| Single consumer cancels | Start one preload, cancel its token before completion | Its callback is not invoked; shared operation may complete and cache content |
| Two consumers, one cancels | Start two requests for the same label; cancel only the first | First callback is suppressed; second receives exactly one completion |
| Cancel after completion | Complete the request, then cancel its token | No exception, duplicate callback, or change to completed content |
| Repeated cancellation | Cancel the same token more than once | Idempotent; no exception or duplicate completion |
| Disconnect during preload | Start home/event preload, then lose gateway connection | Disconnected client's callback is suppressed; shared operation is not globally cancelled |
| Client destruction | Start activity preload, destroy client before completion | Destroyed client's callback is suppressed; no destroyed-object callback is delivered |
| Independent labels | Start preloads for different labels and cancel one | Cancellation does not affect the other label |
| Stale district transition | Begin transition A, then transition B; A completes late | Existing nonce/generation guard rejects A and releases any lease acquired only for A |
| Shared operation failure | Two consumers wait; cancel one; operation fails | Cancelled consumer receives no callback; remaining consumer receives one failure result |
| Callback re-entry | Completion callback requests or cancels another preload | No duplicate completion or corrupted waiter state |

## Invariants to assert

- Each request token is scoped to one consumer and one request.
- A consumer callback is delivered at most once.
- A cancelled consumer callback is never delivered after cancellation has been observed.
- Cancelling one consumer never cancels or removes another consumer's interest.
- Shared operation completion/failure is settled once and all non-cancelled waiters are notified once.
- Cancellation and completion races are deterministic under the implementation's synchronization model.
- Completed downloads remain eligible for the persistent cache even if every waiting consumer has cancelled.
- Gateway disconnect and client teardown detach callback delivery without destroying shared provider state.
- Cancellation does not bypass label validation, cache quota checks, retry limits, or Addressables initialization guards.

## Verification layers

1. **Source-contract tests:** verify token ownership, callback suppression, waiter isolation, gateway lifecycle cancellation, and unchanged lease semantics.
2. **Deterministic unit tests:** use a controllable fake provider to force completion-before-cancel, cancel-before-completion, failure, duplicate completion, and re-entrant callback orderings.
3. **Unity Editor tests:** compile against the pinned Unity and Addressables packages; exercise actual AsyncOperationHandle completion and release behavior.
4. **Android device tests:** verify disconnect, scene/client teardown, low-storage rejection, cache persistence, and repeated navigation under constrained memory/network conditions.

Passing source-contract tests does not imply Unity compilation, Addressables runtime correctness, or Android device verification. Report each layer separately and retain logs/artifacts for runtime claims.

## Explicit non-goals

- Do not cancel a shared Addressables download merely because one consumer no longer needs its callback.
- Do not make `AcquireContent` directly cancellable through this token.
- Do not replace district nonce/generation checks with cancellation.
- Do not release shared handles from an individual consumer's cancellation path.
- Do not claim a download is cached or a scene is ready before the provider reports verified completion.
