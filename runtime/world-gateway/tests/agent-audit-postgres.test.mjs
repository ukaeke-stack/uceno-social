import test from "node:test";
import assert from "node:assert/strict";
import { createPostgresAgentAuditWriter } from "../dist/agent-audit-postgres.js";

const event = {
  eventType: "agent.action.authorization", grantId: "grant-1", agentId: "agent-1",
  ownerUserId: "owner-1", capability: "conversation.respond", worldId: "world-1",
  allowed: true, decisionCode: "authorized", occurredAt: 2_000,
};

test("PostgreSQL audit writer inserts only minimal decision fields", async () => {
  let query;
  const fakeSql = async (strings, ...values) => { query = { strings: [...strings], values }; };
  const writer = createPostgresAgentAuditWriter(fakeSql);
  await writer(event);
  assert.match(query.strings.join("?"), /INSERT INTO virtual_world_agent_authorization_audit/);
  assert.deepEqual(query.values, [
    event.eventType, event.grantId, event.agentId, event.ownerUserId,
    event.capability, event.worldId, null, true, "authorized", 2_000,
  ]);
  assert.equal(query.values.some(value => typeof value === "string" && /prompt|private message/i.test(value)), false);
});

test("PostgreSQL audit writer propagates storage failures", async () => {
  const writer = createPostgresAgentAuditWriter(async () => { throw new Error("database_unavailable"); });
  await assert.rejects(writer(event), /database_unavailable/);
});
