# UCENO AI Agent Identity and Authorization Contract

## Purpose

Define a deny-by-default authorization boundary before AI agents can invoke world, social or commerce actions. An agent is a distinct runtime principal owned by a UCENO user; it is not a substitute for that user's authenticated session.

## Grant model

Each grant binds:
- One stable agent ID to one owner user ID.
- An explicit list of world IDs.
- An explicit list of capabilities.
- Optionally, an allow-list of resource IDs. When omitted, the grant is world-scoped; when present, a resource ID is mandatory and must match.
- Issue time, expiry time and revocation time.

Authorization rejects malformed grants, unknown capabilities, mismatched agent or owner, ungranted worlds/resources, future grants, expired grants and revoked grants. Expiry is exclusive: a grant is invalid at its expiry timestamp.

## Security invariants

1. Default deny. No capability is implied by another capability.
2. No ambient authority. Agent access is limited to the grant and current authenticated owner context.
3. Owner isolation. An agent cannot act for another user.
4. World and resource isolation. Every action is checked against the exact world and optional resource allow-list.
5. Revocation and expiry are checked on every authorization decision.
6. Commerce, messaging, calling and world interaction are separate permissions. A read grant never authorizes a write, purchase, message or call.
7. Audit authorization decisions using identifiers, capability, scope, timestamp and outcome only. Never log prompts, message bodies, credentials or private user content.
8. The authorization evaluator is pure policy code. The gateway must authenticate the user, load grants from a trusted store, apply rate limits and enforce the decision before dispatching any side effect.

## Explicit limitations

This increment does not authenticate agents or users, issue/sign tokens, store grants, implement grant-management APIs, provide cryptographic proof, persist audit events, connect tools, or enforce policy in the live gateway transport. Callers must not treat a successful unit test as production enforcement. Grant creation, delegated consent, revocation propagation and audit storage require a separately reviewed persistence/API integration.

Provider data-policy declarations are not proof of provider compliance. No AI provider credentials or user data are connected by this work.
