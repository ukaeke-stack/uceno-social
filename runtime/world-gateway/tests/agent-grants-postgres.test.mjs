import test from "node:test";
import assert from "node:assert/strict";
import { createPostgresAgentPermissionGrantStore } from "../dist/agent-grants-postgres.js";

const input = {
  grantId: "grant-1", agentId: "agent-1", ownerUserId: "owner-1",
  worldIds: ["world-1"], capabilities: ["world.read", "conversation.respond"],
  resourceIds: ["room-1"], issuedAt: 1_000, expiresAt: 9_000,
};

test("creates a validated grant using parameterized SQL and returns persisted values", async () => {
  let query;
  const fakeSql = async (strings, ...values) => {
    query = { text: strings.join("?"), values };
    return [{
      grantId: "grant-1", agentId: "agent-1", ownerUserId: "owner-1",
      worldIds: ["world-1"], capabilities: ["world.read", "conversation.respond"],
      resourceIds: ["room-1"], issuedAt: new Date(1_000), expiresAt: new Date(9_000), revokedAt: null,
    }];
  };
  const store = createPostgresAgentPermissionGrantStore(fakeSql);
  const result = await store.create(input);
  assert.match(query.text, /INSERT INTO virtual_world_agent_permission_grants/);
  assert.deepEqual(query.values, ["grant-1", "agent-1", "owner-1", ["world-1"],
    ["world.read", "conversation.respond"], ["room-1"], 1_000, 9_000]);
  assert.equal(result.ownerUserId, "owner-1");
  assert.equal(result.expiresAt, 9_000);
});

test("rejects empty scope, duplicate capabilities, unknown permissions and invalid expiry", async () => {
  const store = createPostgresAgentPermissionGrantStore(async () => []);
  await assert.rejects(store.create({ ...input, worldIds: [] }), /Invalid agent permission grant/);
  await assert.rejects(store.create({ ...input, capabilities: ["world.read", "world.read"] }), /Invalid agent permission grant/);
  await assert.rejects(store.create({ ...input, capabilities: ["root"] }), /Invalid agent permission grant/);
  await assert.rejects(store.create({ ...input, expiresAt: 1_000 }), /Invalid agent permission grant/);
});

test("loads a grant only within the authenticated owner's scope", async () => {
  let values;
  const fakeSql = async (_strings, ...params) => {
    values = params;
    return [];
  };
  const store = createPostgresAgentPermissionGrantStore(fakeSql);
  assert.equal(await store.loadForOwner("grant-1", "owner-2"), null);
  assert.deepEqual(values, ["grant-1", "owner-2"]);
  assert.equal(await store.loadForOwner("grant-1", ""), null);
});

test("revoke is owner-scoped and only changes an active grant", async () => {
  let query;
  const fakeSql = async (strings, ...values) => {
    query = { text: strings.join("?"), values };
    return [{ grant_id: "grant-1" }];
  };
  const store = createPostgresAgentPermissionGrantStore(fakeSql);
  assert.equal(await store.revokeForOwner("grant-1", "owner-1", 4_000), true);
  assert.match(query.text, /owner_user_id = \?/);
  assert.match(query.text, /revoked_at IS NULL/);
  assert.deepEqual(query.values, [4_000, "grant-1", "owner-1"]);
});

test("reports false when a grant was absent, foreign-owned or already revoked", async () => {
  const store = createPostgresAgentPermissionGrantStore(async () => []);
  assert.equal(await store.revokeForOwner("grant-1", "owner-2", 4_000), false);
});

test("database errors propagate instead of creating an in-memory fallback", async () => {
  const store = createPostgresAgentPermissionGrantStore(async () => { throw new Error("database_unavailable"); });
  await assert.rejects(store.create(input), /database_unavailable/);
  await assert.rejects(store.loadForOwner("grant-1", "owner-1"), /database_unavailable/);
  await assert.rejects(store.revokeForOwner("grant-1", "owner-1", 4_000), /database_unavailable/);
});
