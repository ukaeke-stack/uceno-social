import test from "node:test";
import assert from "node:assert/strict";
import { assertDistinctAgentAuthorizationLogin } from "../dist/agent-authorization-database-policy.js";

test("accepts separate world and authorization login roles", () => {
  assert.doesNotThrow(() => assertDistinctAgentAuthorizationLogin(
    { session_user: "uceno_world_gateway", current_user: "uceno_world_gateway" },
    { session_user: "uceno_agent_authorization", current_user: "uceno_agent_authorization" },
  ));
});

test("rejects different URLs authenticated as the same PostgreSQL login", () => {
  assert.throws(() => assertDistinctAgentAuthorizationLogin(
    { session_user: "uceno_gateway", current_user: "uceno_gateway" },
    { session_user: "uceno_gateway", current_user: "uceno_gateway" },
  ), /distinct PostgreSQL login/);
});

test("rejects an authorization login that switches PostgreSQL roles", () => {
  assert.throws(() => assertDistinctAgentAuthorizationLogin(
    { session_user: "uceno_gateway", current_user: "uceno_gateway" },
    { session_user: "uceno_agent_authorization", current_user: "uceno_shared" },
  ), /must not switch PostgreSQL roles/);
});

test("rejects missing identity values", () => {
  assert.throws(() => assertDistinctAgentAuthorizationLogin(
    { session_user: " ", current_user: "world" },
    { session_user: "agent", current_user: "agent" },
  ), /Could not verify/);
});