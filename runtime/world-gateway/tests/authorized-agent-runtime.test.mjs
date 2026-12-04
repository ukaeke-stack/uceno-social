import test from "node:test";
import assert from "node:assert/strict";
import { IntelligenceProviderRegistry } from "../dist/intelligence-provider.js";
import { generateAuthorizedAgentText } from "../dist/authorized-agent-runtime.js";

const grant = (overrides = {}) => ({
  grantId: "grant-001",
  agentId: "assistant-001",
  ownerUserId: "user-001",
  worldIds: ["world-a"],
  capabilities: ["conversation.respond"],
  issuedAt: 1_000,
  expiresAt: 5_000,
  revokedAt: null,
  ...overrides,
});
const action = (overrides = {}) => ({
  agentId: "assistant-001",
  ownerUserId: "user-001",
  capability: "conversation.respond",
  worldId: "world-a",
  ...overrides,
});
const request = (overrides = {}) => ({
  auditWriter: async () => {},
  grant: grant(),
  action: action(),
  now: 2_000,
  messages: [{ role: "user", content: "Hello" }],
  maxOutputTokens: 64,
  ...overrides,
});
function registry(counter = { calls: 0 }) {
  const value = new IntelligenceProviderRegistry();
  value.register({
    provider: {
      id: "test-provider",
      capabilities: ["text.generate"],
      dataPolicy: { retention: "zero-retention", trainingUse: "never", processingRegions: ["eu"] },
      isAvailable: () => true,
      generateText: async () => {
        counter.calls++;
        return { text: "Hello from UCENO AI" };
      },
    },
  });
  return value;
}

test("authorized conversation request persists its decision before provider invocation", async () => {
  const counter = { calls: 0 };
  const events = [];
  const result = await generateAuthorizedAgentText(registry(counter), request({
    auditWriter: async event => { events.push(event); assert.equal(counter.calls, 0); },
  }));
  assert.equal(events.length, 1);
  assert.equal(events[0].decisionCode, "authorized");
  assert.equal(result.authorized, true);
  if (!result.authorized) return;
  assert.equal(counter.calls, 1);
  assert.equal(result.execution.providerId, "test-provider");
  assert.equal(result.auditEvent.decisionCode, "authorized");
  assert.equal("messages" in result.auditEvent, false);
});

test("denied capability never invokes a provider", async () => {
  const counter = { calls: 0 };
  const result = await generateAuthorizedAgentText(
    registry(counter),
    request({ grant: grant({ capabilities: ["world.read"] }) }),
  );
  assert.equal(result.authorized, false);
  if (result.authorized) return;
  assert.equal(result.decision.code, "capability_not_granted");
  assert.equal(counter.calls, 0);
});

test("owner mismatch never invokes a provider", async () => {
  const counter = { calls: 0 };
  const result = await generateAuthorizedAgentText(
    registry(counter),
    request({ action: action({ ownerUserId: "someone-else" }) }),
  );
  assert.equal(result.authorized, false);
  if (result.authorized) return;
  assert.equal(result.decision.code, "owner_mismatch");
  assert.equal(counter.calls, 0);
});

test("world mismatch never invokes a provider", async () => {
  const counter = { calls: 0 };
  const result = await generateAuthorizedAgentText(
    registry(counter),
    request({ action: action({ worldId: "world-b" }) }),
  );
  assert.equal(result.authorized, false);
  if (result.authorized) return;
  assert.equal(result.decision.code, "world_not_granted");
  assert.equal(counter.calls, 0);
});

test("expired grant never invokes a provider", async () => {
  const counter = { calls: 0 };
  const result = await generateAuthorizedAgentText(
    registry(counter),
    request({ now: 5_000 }),
  );
  assert.equal(result.authorized, false);
  if (result.authorized) return;
  assert.equal(result.decision.code, "grant_expired");
  assert.equal(counter.calls, 0);
});

test("text generation rejects a different capability instead of widening permission", async () => {
  await assert.rejects(
    generateAuthorizedAgentText(registry(), request({
      action: action({ capability: "world.interact" }),
    })),
    /requires the conversation.respond capability/,
  );
});

test("provider data-policy constraints are preserved after authorization", async () => {
  const counter = { calls: 0 };
  const value = registry(counter);
  const result = await generateAuthorizedAgentText(value, request({
    requireNoTraining: true,
    requireZeroRetention: true,
    allowedProcessingRegions: ["eu"],
  }));
  assert.equal(result.authorized, true);
  assert.equal(counter.calls, 1);
});


test("denied valid requests persist a minimal authorization event", async () => {
  const counter = { calls: 0 };
  const events = [];
  const result = await generateAuthorizedAgentText(registry(counter), request({
    grant: grant({ capabilities: ["world.read"] }),
    auditWriter: async event => events.push(event),
  }));
  assert.equal(result.authorized, false);
  assert.equal(events.length, 1);
  assert.equal(events[0].allowed, false);
  assert.equal(events[0].decisionCode, "capability_not_granted");
  assert.equal("messages" in events[0], false);
  assert.equal(counter.calls, 0);
});

test("audit persistence failure prevents provider invocation", async () => {
  const counter = { calls: 0 };
  await assert.rejects(
    generateAuthorizedAgentText(registry(counter), request({
      auditWriter: async () => { throw new Error("audit_store_unavailable"); },
    })),
    /audit_store_unavailable/,
  );
  assert.equal(counter.calls, 0);
});

import { generateAuthenticatedAgentText } from "../dist/authorized-agent-runtime.js";

const sessionRequest = {
  authenticatedOwnerUserId: "user-001", grantId: "grant-001", agentId: "assistant-001",
  capability: "conversation.respond", worldId: "world-a", now: 2_000,
  messages: [{ role: "user", content: "Hi" }], maxOutputTokens: 64,
};
const persistedGrantStore = { loadForOwner: async (id, owner) => {
  assert.equal(id, "grant-001"); assert.equal(owner, "user-001"); return grant();
} };
const persistedConsentStore = { loadActiveForRequest: async value => {
  assert.equal(value.authenticatedOwnerUserId, "user-001");
  assert.equal(value.agentId, "assistant-001");
  assert.equal(value.grantId, "grant-001");
  assert.equal(value.worldId, "world-a");
  assert.equal(value.capability, "conversation.respond");
  return { consentId:"consent-1" };
} };

test("authenticated runtime enforces persisted grant and consent before provider invocation", async () => {
  const counter={calls:0}, events=[];
  const result=await generateAuthenticatedAgentText(registry(counter),persistedGrantStore,persistedConsentStore,
    async event=>{events.push(event);assert.equal(counter.calls,0);},sessionRequest);
  assert.equal(result.authorized,true);
  assert.equal(events.length,1);
  assert.equal(events[0].decisionCode,"authorized");
  assert.equal(counter.calls,1);
});

test("authenticated runtime never invokes provider without consent", async () => {
  const counter={calls:0}, events=[];
  const noConsent={loadActiveForRequest:async()=>null};
  const result=await generateAuthenticatedAgentText(registry(counter),persistedGrantStore,noConsent,
    async event=>events.push(event),sessionRequest);
  assert.equal(result.authorized,false);
  if(result.authorized)return;
  assert.equal(result.decision.code,"consent_required");
  assert.equal(events[0].decisionCode,"consent_required");
  assert.equal(counter.calls,0);
});

test("authenticated runtime fails closed on grant, consent or audit persistence failures", async () => {
  const counter={calls:0};
  await assert.rejects(generateAuthenticatedAgentText(registry(counter),
    {loadForOwner:async()=>{throw new Error("grant_db_down");}},persistedConsentStore,async()=>{},sessionRequest),/grant_db_down/);
  await assert.rejects(generateAuthenticatedAgentText(registry(counter),persistedGrantStore,
    {loadActiveForRequest:async()=>{throw new Error("consent_db_down");}},async()=>{},sessionRequest),/consent_db_down/);
  await assert.rejects(generateAuthenticatedAgentText(registry(counter),persistedGrantStore,persistedConsentStore,
    async()=>{throw new Error("audit_db_down");},sessionRequest),/audit_db_down/);
  assert.equal(counter.calls,0);
});

test("authenticated runtime uses only the trusted session owner, not client owner fields", async () => {
  let ownerSeen;
  const store={loadForOwner:async(_id,owner)=>{ownerSeen=owner;return grant();}};
  await generateAuthenticatedAgentText(registry(),store,persistedConsentStore,async()=>{},
    {...sessionRequest,ownerUserId:"attacker"});
  assert.equal(ownerSeen,"user-001");
});
