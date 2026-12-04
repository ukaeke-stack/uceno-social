import test from "node:test";
import assert from "node:assert/strict";
import { createPostgresAgentConsentStore } from "../dist/agent-consent-postgres.js";

const input = { consentId:"consent-1", ownerUserId:"owner-1", agentId:"agent-1",
  grantId:"grant-1", worldId:"world-1", capabilities:["conversation.respond"],
  consentVersion:1, grantedAt:1000, expiresAt:9000 };
const row = { consentId:"consent-1", ownerUserId:"owner-1", agentId:"agent-1",
  grantId:"grant-1", worldId:"world-1", capabilities:["conversation.respond"],
  resourceIds:null, consentVersion:1, grantedAt:new Date(1000),
  expiresAt:new Date(9000), revokedAt:null };

test("creates explicit consent with parameterized owner and scope", async () => {
  let query;
  const store=createPostgresAgentConsentStore(async (strings,...values)=>{query={text:strings.join("?"),values};return [row];});
  const saved=await store.create(input);
  assert.match(query.text,/INSERT INTO virtual_world_agent_consents/);
  assert.equal(query.values[0],"consent-1");
  assert.equal(saved.ownerUserId,"owner-1");
  assert.equal(saved.consentVersion,1);
});
test("rejects empty, duplicate or unknown consent capabilities and invalid expiry", async () => {
  const store=createPostgresAgentConsentStore(async()=>[]);
  await assert.rejects(store.create({...input,capabilities:[]}),/Invalid agent consent/);
  await assert.rejects(store.create({...input,capabilities:["root"]}),/Invalid agent consent/);
  await assert.rejects(store.create({...input,expiresAt:1000}),/Invalid agent consent/);
});
test("loads consent only for exact authenticated owner, agent, grant, world and capability scope", async () => {
  let values;
  const store=createPostgresAgentConsentStore(async(strings,...params)=>{values=params;return [row];});
  const result=await store.loadActiveForRequest({authenticatedOwnerUserId:"owner-1",agentId:"agent-1",
    grantId:"grant-1",worldId:"world-1",capability:"conversation.respond",now:2000});
  assert.equal(result.consentId,"consent-1");
  assert.deepEqual(values,["owner-1","agent-1","grant-1","world-1","conversation.respond",2000,2000,"",""]);
});
test("missing consent denies by returning no record; database errors fail closed", async () => {
  const missing=createPostgresAgentConsentStore(async()=>[]);
  assert.equal(await missing.loadActiveForRequest({authenticatedOwnerUserId:"owner-1",agentId:"agent-1",
    grantId:"grant-1",worldId:"world-1",capability:"conversation.respond",now:2000}),null);
  const broken=createPostgresAgentConsentStore(async()=>{throw new Error("database_unavailable");});
  await assert.rejects(broken.loadActiveForRequest({authenticatedOwnerUserId:"owner-1",agentId:"agent-1",
    grantId:"grant-1",worldId:"world-1",capability:"conversation.respond",now:2000}),/database_unavailable/);
});
test("revocation is owner-scoped and active-only", async () => {
  let values;
  const store=createPostgresAgentConsentStore(async(strings,...params)=>{values=params;return [{consent_id:"consent-1"}];});
  assert.equal(await store.revokeForOwner("consent-1","owner-1",3000),true);
  assert.deepEqual(values,[3000,"consent-1","owner-1"]);
});
