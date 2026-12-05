import test from "node:test";
import assert from "node:assert/strict";
import { createPostgresAgentSessionAssertionReplayStore } from "../dist/agent-session-assertion-replay-postgres.js";

const jti = "11111111-1111-4111-8111-111111111111";
const owner = "22222222-2222-4222-8222-222222222222";

test("replay store atomically inserts a one-time JTI with owner and expiry", async () => {
  let query;
  const fakeSql = async (strings, ...values) => {
    query = { text: strings.join("?"), values };
    return [{ assertionId: jti }];
  };
  const store = createPostgresAgentSessionAssertionReplayStore(fakeSql);
  assert.equal(await store.consume(jti, owner, 70_000, 10_000), true);
  assert.ok(query.text.includes("INSERT INTO virtual_world_agent_session_assertion_replays"));
  assert.ok(query.text.includes("ON CONFLICT (assertion_id) DO NOTHING"));
  assert.deepEqual(query.values, [jti, owner, 70_000, 10_000]);
});

test("duplicate JTI is rejected as a replay", async () => {
  const store = createPostgresAgentSessionAssertionReplayStore(async () => []);
  assert.equal(await store.consume(jti, owner, 70_000, 10_000), false);
});

test("invalid identities and expired assertions fail closed without a database write", async () => {
  let calls = 0;
  const store = createPostgresAgentSessionAssertionReplayStore(async () => { calls += 1; return []; });
  assert.equal(await store.consume("bad", owner, 70_000, 10_000), false);
  assert.equal(await store.consume(jti, "bad", 70_000, 10_000), false);
  assert.equal(await store.consume(jti, owner, 10_000, 10_000), false);
  assert.equal(calls, 0);
});

test("database failures propagate so callers cannot treat failed replay checks as success", async () => {
  const store = createPostgresAgentSessionAssertionReplayStore(async () => { throw new Error("db_unavailable"); });
  await assert.rejects(store.consume(jti, owner, 70_000, 10_000), /db_unavailable/);
});
