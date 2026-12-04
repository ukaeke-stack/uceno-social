import test from "node:test";
import assert from "node:assert/strict";
import {
  authorizeAgentAction,
  createAgentAuthorizationAuditEvent,
} from "../dist/agent-authorization.js";

const grant = (overrides = {}) => ({
  grantId: "grant-001",
  agentId: "assistant-001",
  ownerUserId: "user-001",
  worldIds: ["world-a"],
  capabilities: ["world.read", "world.interact"],
  resourceIds: ["door-1"],
  issuedAt: 1_000,
  expiresAt: 5_000,
  revokedAt: null,
  ...overrides,
});
const request = (overrides = {}) => ({
  agentId: "assistant-001",
  ownerUserId: "user-001",
  capability: "world.read",
  worldId: "world-a",
  resourceId: "door-1",
  ...overrides,
});

test("allows an action only when every grant boundary matches", () => {
  assert.deepEqual(authorizeAgentAction(grant(), request(), 2_000),
    { allowed: true, code: "authorized" });
});

test("denies an unlisted capability by default", () => {
  assert.deepEqual(authorizeAgentAction(grant(), request({ capability: "commerce.purchase" }), 2_000),
    { allowed: false, code: "capability_not_granted" });
});

test("prevents another agent from using a grant", () => {
  assert.deepEqual(authorizeAgentAction(grant(), request({ agentId: "agent-other" }), 2_000),
    { allowed: false, code: "agent_mismatch" });
});

test("prevents an agent from crossing the owner's identity boundary", () => {
  assert.deepEqual(authorizeAgentAction(grant(), request({ ownerUserId: "user-other" }), 2_000),
    { allowed: false, code: "owner_mismatch" });
});

test("restricts actions to explicitly granted worlds", () => {
  assert.deepEqual(authorizeAgentAction(grant(), request({ worldId: "world-b" }), 2_000),
    { allowed: false, code: "world_not_granted" });
});

test("restricts actions to explicitly granted resources", () => {
  assert.deepEqual(authorizeAgentAction(grant(), request({ resourceId: "door-2" }), 2_000),
    { allowed: false, code: "resource_not_granted" });
  assert.deepEqual(authorizeAgentAction(grant(), request({ resourceId: undefined }), 2_000),
    { allowed: false, code: "resource_not_granted" });
});

test("supports world-wide grants only when resourceIds are intentionally omitted", () => {
  assert.deepEqual(authorizeAgentAction(grant({ resourceIds: undefined }),
    request({ resourceId: undefined }), 2_000), { allowed: true, code: "authorized" });
});

test("rejects revoked grants", () => {
  assert.deepEqual(authorizeAgentAction(grant({ revokedAt: 1_500 }), request(), 2_000),
    { allowed: false, code: "grant_revoked" });
});

test("rejects grants before issue time and at the expiry boundary", () => {
  assert.deepEqual(authorizeAgentAction(grant(), request(), 999),
    { allowed: false, code: "grant_not_yet_valid" });
  assert.deepEqual(authorizeAgentAction(grant(), request(), 5_000),
    { allowed: false, code: "grant_expired" });
});

test("rejects malformed grants and timestamps", () => {
  assert.equal(authorizeAgentAction(grant({ capabilities: ["root"] }), request(), 2_000).code, "invalid_grant");
  assert.equal(authorizeAgentAction(grant({ worldIds: [] }), request(), 2_000).code, "invalid_grant");
  assert.equal(authorizeAgentAction(grant({ expiresAt: 1_000 }), request(), 2_000).code, "invalid_grant");
  assert.equal(authorizeAgentAction(grant(), request(), Number.NaN).code, "invalid_grant");
});

test("audit event records the decision without action payloads", () => {
  const decision = authorizeAgentAction(grant(), request(), 2_000);
  assert.deepEqual(createAgentAuthorizationAuditEvent(grant(), request(), decision, 2_000), {
    eventType: "agent.action.authorization",
    grantId: "grant-001",
    agentId: "assistant-001",
    ownerUserId: "user-001",
    capability: "world.read",
    worldId: "world-a",
    resourceId: "door-1",
    allowed: true,
    decisionCode: "authorized",
    occurredAt: 2_000,
  });
});
