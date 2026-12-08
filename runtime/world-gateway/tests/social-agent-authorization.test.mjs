import test from "node:test";
import assert from "node:assert/strict";
import { SignJWT } from "jose";
import { authorizeSocialAgentAction } from "../dist/social-agent-authorization.js";

const secret = "b".repeat(48);
const owner = "22222222-2222-4222-8222-222222222222";
const jti = "11111111-1111-4111-8111-111111111111";
const now = new Date("2026-12-06T00:00:00.000Z");
async function makeAssertion() {
  return new SignJWT({ scope: "agent-runtime" }).setProtectedHeader({ alg: "HS256" })
    .setIssuer("uceno-social").setAudience("uceno-agent-runtime").setSubject(owner)
    .setJti(jti).setIssuedAt(Math.floor(now.getTime()/1000))
    .setExpirationTime(Math.floor(now.getTime()/1000)+45)
    .sign(new TextEncoder().encode(secret));
}
const grant = {grantId:"grant-1",agentId:"agent-1",ownerUserId:owner,worldIds:["world-1"],
  capabilities:["conversation.respond"],issuedAt:now.getTime()-1000,expiresAt:now.getTime()+60000,revokedAt:null};
const consent = {loadActiveForRequest:async()=>({consentId:"c-1"})};
function input(assertion, overrides={}) {
  return {assertion,sessionSecret:secret,now,replayStore:{consume:async()=>true},
    grantStore:{loadForOwner:async()=>grant},consentStore:consent,auditWriter:async()=>{},
    grantId:"grant-1",agentId:"agent-1",capability:"conversation.respond",worldId:"world-1",...overrides};
}

test("consumes verified Social assertion before loading grant and consent", async()=>{
  const order=[];
  const result=await authorizeSocialAgentAction(input(await makeAssertion(),{
    replayStore:{consume:async()=>{order.push("replay");return true;}},
    grantStore:{loadForOwner:async(id,ownerId)=>{order.push("grant");assert.equal(ownerId,owner);return grant;}},
    consentStore:{loadActiveForRequest:async()=>{order.push("consent");return {consentId:"c-1"};}},
    auditWriter:async()=>{order.push("audit");}
  }));
  assert.deepEqual(order,["replay","grant","consent","audit"]);
  assert.equal(result.authenticated,true);
  assert.equal(result.authorization.allowed,true);
  assert.equal(result.session.ownerUserId,owner);
});

test("invalid or replayed Social assertion does not load grants or consent",async()=>{
  let reads=0;
  const invalid=await authorizeSocialAgentAction(input("not-a-token",{
    grantStore:{loadForOwner:async()=>{reads++;return grant;}}
  }));
  assert.deepEqual(invalid,{authenticated:false,decision:null});
  assert.equal(reads,0);
  const replay=await authorizeSocialAgentAction(input(await makeAssertion(),{
    replayStore:{consume:async()=>false},
    grantStore:{loadForOwner:async()=>{reads++;return grant;}}
  }));
  assert.deepEqual(replay,{authenticated:false,decision:null});
  assert.equal(reads,0);
});

test("consent denial is durably audited and never becomes an allowed action",async()=>{
  let event;
  const result=await authorizeSocialAgentAction(input(await makeAssertion(),{
    consentStore:{loadActiveForRequest:async()=>null},
    auditWriter:async value=>{event=value;}
  }));
  assert.equal(result.authenticated,true);
  assert.equal(result.authorization.allowed,false);
  assert.equal(result.authorization.decision.code,"consent_required");
  assert.equal(event.decisionCode,"consent_required");
  assert.equal(event.allowed,false);
});

test("replay, consent and audit storage failures fail closed",async()=>{
  await assert.rejects(authorizeSocialAgentAction(input(await makeAssertion(),{
    replayStore:{consume:async()=>{throw new Error("replay_down");}}
  })),/replay_down/);
  await assert.rejects(authorizeSocialAgentAction(input(await makeAssertion(),{
    consentStore:{loadActiveForRequest:async()=>{throw new Error("consent_down");}}
  })),/consent_down/);
  await assert.rejects(authorizeSocialAgentAction(input(await makeAssertion(),{
    auditWriter:async()=>{throw new Error("audit_down");}
  })),/audit_down/);
});

test("invalid action envelopes are rejected before consuming the one-time assertion",async()=>{
  let consumes=0;
  const base=input(await makeAssertion(),{
    replayStore:{consume:async()=>{consumes++;return true;}}
  });
  await assert.rejects(authorizeSocialAgentAction({...base,capability:"admin.root"}),/Invalid Social agent authorization request/);
  await assert.rejects(authorizeSocialAgentAction({...base,worldId:" "}),/Invalid Social agent authorization request/);
  await assert.rejects(authorizeSocialAgentAction({...base,resourceId:"x".repeat(257)}),/Invalid Social agent authorization request/);
  await assert.rejects(authorizeSocialAgentAction({...base,assertion:"x".repeat(8193)}),/Invalid Social agent authorization request/);
  assert.equal(consumes,0);
});


test("cancellation after grant lookup prevents consent lookup and audit write", async () => {
  let consentReads = 0;
  let auditWrites = 0;
  const controller = new AbortController();
  const result = authorizeSocialAgentAction(input(await makeAssertion(), {
    signal: controller.signal,
    grantStore: { loadForOwner: async () => { controller.abort(new Error("lease_lost")); return grant; } },
    consentStore: { loadActiveForRequest: async () => { consentReads += 1; return { consentId: "c-1" }; } },
    auditWriter: async () => { auditWrites += 1; },
  }));
  await assert.rejects(result, /lease_lost/);
  assert.equal(consentReads, 0);
  assert.equal(auditWrites, 0);
});
