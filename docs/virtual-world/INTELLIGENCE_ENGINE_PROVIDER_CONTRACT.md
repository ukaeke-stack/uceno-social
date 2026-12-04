# UCENO Intelligence Engine — Provider Contract

Status: first provider-neutral routing foundation implemented in source; no live provider connected.

## Scope of this increment

The gateway now has a vendor-neutral provider interface and registry for text generation. It defines capability declarations, processing-region and data-handling metadata, deterministic preference/priority routing, provider allow-lists, cancellation, and conservative fallback.

No vendor SDK, API key, network call, model, paid service, prompt logging, or production endpoint is included. This is an architectural foundation, not a functioning AI chat service.

## Contract

- Providers implement `IntelligenceProvider` and declare a stable ID, supported capabilities, availability and data policy.
- Requests specify messages, output bounds and optional provider/region/privacy constraints.
- Routing selects only providers satisfying all declared constraints.
- Provider preference is explicit; otherwise priority descending and provider ID ascending make selection deterministic.
- Fallback occurs only for `ProviderTransientError`. Unknown, authentication, policy and malformed-response errors fail closed rather than silently forwarding user data to another provider.
- The registry exposes metadata only; adapter internals and credentials are never returned.
- Callers own conversation storage, consent, user identity, agent permissions, moderation and audit. The registry does not infer or grant these privileges.

## Security and data-handling requirements

Provider metadata is a declaration, not independent proof of a vendor's practices. Before registering a real adapter, verify its contractual retention/training terms, processing regions, subprocessors, deletion process, encryption, incident handling and rate limits. Do not pass sensitive or private user content until a privacy/security review approves the provider and the request policy.

A real integration must add contract tests for provider switching, timeouts, cancellation, rate limiting, structured errors, token accounting, streaming semantics and redaction. Never log prompts, credentials or raw private model responses by default.

## Not yet implemented

- Live provider adapters or credentials.
- Streaming text, speech recognition/synthesis, embeddings or tool execution.
- Agent identity, scoped authorization, revocation or audit persistence.
- Persistent character memory, consent UI or deletion workflows.
- Model quality evaluation, safety/moderation pipeline, billing/cost telemetry or production routing.
- Deployment, production migration, Unity integration or Android verification.

## Next engineering increments

1. Define agent identity and capability-scoped authorization before exposing tools or world actions.
2. Add provider adapter contract tests using fake adapters, then integrate a provider only after privacy/security and cost review.
3. Add request-level moderation and safety policy before user-facing generation.
4. Add privacy-preserving metrics without prompt/content capture.
