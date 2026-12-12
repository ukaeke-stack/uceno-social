import test from "node:test";
import assert from "node:assert/strict";
import { createPostgresTransactionalAgentAuthorizer } from "../dist/agent-authorization-transaction.js";

const request = {
  authenticatedOwnerUserId: "owner-1",
  grantId: "grant-1",
  agentId: "agent-1",
  capability: "world.read",
  worldId: "world-1",
  now: 2_000,
};
const grant = {
  grantId: "grant-1",
  agentId: "agent-1",
  ownerUserId: "owner-1",
  worldIds: ["world-1"],
  capabilities: ["world.read"],
  resourceIds: null,
  issuedAt: new Date(1_000),
  expiresAt: new Date(9_000),
  revokedAt: null,
};

function fakeDatabase({ grantRows = [grant], consentRows = [{ consentId: "consent-1" }],
  failAudit = false } = {}) {
  const calls = [];
  let transactionCount = 0;
  const tx = async (strings, ...values) => {
    const query = strings.join("?");
    calls.push({ query, values, transaction: true });
    if (query.includes("FROM virtual_world_agent_permission_grants")) return grantRows;
    if (query.includes("FROM virtual_world_agent_consents")) return consentRows;
    if (query.includes("INSERT INTO virtual_world_agent_authorization_audit")) {
      if (failAudit) throw new Error("audit_write_failed");
      return [];
    }
    throw new Error("unexpected_transaction_query");
  };
  const sql = async () => { throw new Error("query_outside_transaction"); };
  sql.begin = async callback => {
    transactionCount += 1;
    return callback(tx);
  };
  return { sql, calls, get transactionCount() { return transactionCount; } };
}

test("allowed decision locks grant then consent and writes audit in one transaction", async () => {
  const db = fakeDatabase();
  const authorize = createPostgresTransactionalAgentAuthorizer(db.sql);
  const result = await authorize(request);

  assert.equal(result.allowed, true);
  assert.equal(result.decision.code, "authorized");
  assert.equal(result.auditEvent.allowed, true);
  assert.equal(db.transactionCount, 1);
  assert.equal(db.calls.length, 3);
  assert.match(db.calls[0].query, /FROM virtual_world_agent_permission_grants[\s\S]*FOR UPDATE/);
  assert.match(db.calls[1].query, /FROM virtual_world_agent_consents[\s\S]*FOR UPDATE/);
  assert.match(db.calls[2].query, /INSERT INTO virtual_world_agent_authorization_audit/);
  assert.ok(db.calls.every(call => call.transaction));
});

test("missing consent denies and records the denial inside the same transaction", async () => {
  const db = fakeDatabase({ consentRows: [] });
  const result = await createPostgresTransactionalAgentAuthorizer(db.sql)(request);

  assert.equal(result.allowed, false);
  assert.equal(result.decision.code, "consent_required");
  assert.equal(result.auditEvent.allowed, false);
  assert.equal(db.transactionCount, 1);
  assert.equal(db.calls.length, 3);
  assert.match(db.calls[2].query, /INSERT INTO virtual_world_agent_authorization_audit/);
});

test("missing owner-scoped grant denies and records the attempt without querying consent", async () => {
  const db = fakeDatabase({ grantRows: [] });
  const result = await createPostgresTransactionalAgentAuthorizer(db.sql)(request);

  assert.equal(result.allowed, false);
  assert.equal(result.decision.code, "invalid_grant");
  assert.equal(result.auditEvent.allowed, false);
  assert.equal(db.calls.length, 2);
  assert.match(db.calls[0].query, /owner_user_id = \?/);
  assert.match(db.calls[1].query, /INSERT INTO virtual_world_agent_authorization_audit/);
});

test("audit failure rejects the transaction instead of returning an authorization decision", async () => {
  const db = fakeDatabase({ failAudit: true });
  await assert.rejects(
    createPostgresTransactionalAgentAuthorizer(db.sql)(request),
    /audit_write_failed/,
  );
  assert.equal(db.transactionCount, 1);
  assert.match(db.calls.at(-1).query, /INSERT INTO virtual_world_agent_authorization_audit/);
});

test("aborted request is rejected before opening a database transaction", async () => {
  const db = fakeDatabase();
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(
    createPostgresTransactionalAgentAuthorizer(db.sql)(request, controller.signal),
    error => error?.name === "AbortError",
  );
  assert.equal(db.transactionCount, 0);
  assert.equal(db.calls.length, 0);
});
