import test from "node:test";
import assert from "node:assert/strict";
import { authorizeAuthenticatedAgentRequest } from "../dist/agent-request-authorization.js";

const grant = {
  grantId: "grant-1", agentId: "agent-1", ownerUserId: "owner-1",
  worldIds: ["world-1"], capabilities: ["conversation.respond"],
  issuedAt: 1_000, expiresAt: 9_000, revokedAt: null,
};
const request = {
  authenticatedOwnerUserId: "owner-1", grantId: "grant-1", agentId: "agent-1",
  capability: "conversation.respond", worldId: "world-1", now: 2_000,
};

test("loads grant using verified session owner and audits allowed action", async () => {
  let loaded, audited;
  const store = { loadForOwner: async (...args) => { loaded = args; return grant; } };
  const result = await authorizeAuthenticatedAgentRequest(store, async event => { audited = event; }, request);
  assert.deepEqual(loaded, ["grant-1", "owner-1"]);
  assert.equal(result.allowed, true);
  assert.equal(audited.allowed, true);
  assert.equal(audited.ownerUserId, "owner-1");
});

test("never accepts a client-supplied owner identity in place of session identity", async () => {
  let loaded;
  const store = { loadForOwner: async (...args) => { loaded = args; return null; } };
  const result = await authorizeAuthenticatedAgentRequest(store, async () => {}, {
    ...request, authenticatedOwnerUserId: "owner-1", ownerUserId: "attacker",
  });
  assert.deepEqual(loaded, ["grant-1", "owner-1"]);
  assert.equal(result.allowed, false);
  assert.equal(result.decision.code, "invalid_grant");
});

test("reloads the grant on every request so revocation is observed immediately", async () => {
  let revoked = false, reads = 0;
  const store = { loadForOwner: async () => {
    reads++;
    return { ...grant, revokedAt: revoked ? 2_500 : null };
  } };
  const audit = async () => {};
  assert.equal((await authorizeAuthenticatedAgentRequest(store, audit, request)).allowed, true);
  revoked = true;
  const result = await authorizeAuthenticatedAgentRequest(store, audit, { ...request, now: 3_000 });
  assert.equal(reads, 2);
  assert.equal(result.allowed, false);
  assert.equal(result.decision.code, "grant_revoked");
});

test("denies unknown or foreign-owned grants without invoking the audit or action", async () => {
  let audited = false;
  const store = { loadForOwner: async () => null };
  const result = await authorizeAuthenticatedAgentRequest(store, async () => { audited = true; }, request);
  assert.equal(result.allowed, false);
  assert.equal(audited, false);
});

test("fails closed when the durable audit writer fails", async () => {
  const store = { loadForOwner: async () => grant };
  await assert.rejects(
    authorizeAuthenticatedAgentRequest(store, async () => { throw new Error("audit_unavailable"); }, request),
    /audit_unavailable/,
  );
});

test("requires an authenticated owner identity before loading a grant", async () => {
  let loaded = false;
  const store = { loadForOwner: async () => { loaded = true; return grant; } };
  await assert.rejects(
    authorizeAuthenticatedAgentRequest(store, async () => {}, { ...request, authenticatedOwnerUserId: "" }),
    /verified authenticated owner identity/,
  );
  assert.equal(loaded, false);
});
