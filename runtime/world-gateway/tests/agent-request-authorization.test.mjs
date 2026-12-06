import test from "node:test";
import assert from "node:assert/strict";
import { authorizeAuthenticatedAgentRequest } from "../dist/agent-request-authorization.js";

const grant = { grantId:"grant-1", agentId:"agent-1", ownerUserId:"owner-1",
  worldIds:["world-1"], capabilities:["conversation.respond"], issuedAt:1000, expiresAt:9000, revokedAt:null };
const request = { authenticatedOwnerUserId:"owner-1", grantId:"grant-1", agentId:"agent-1",
  capability:"conversation.respond", worldId:"world-1", now:2000 };
const activeConsent = { consentId:"consent-1", ownerUserId:"owner-1", agentId:"agent-1",
  grantId:"grant-1", worldId:"world-1", capabilities:["conversation.respond"],
  resourceIds:null, consentVersion:1, grantedAt:1000, expiresAt:9000, revokedAt:null };
const activeConsentStore = { loadActiveForRequest: async () => activeConsent };
const authorize = (store, audit, req=request, consentStore=activeConsentStore) =>
  authorizeAuthenticatedAgentRequest(store, consentStore, audit, req);

test("requires both verified owner grant and active explicit consent; audits allow", async () => {
  let loaded, consentRequest, audited;
  const store = { loadForOwner: async (...args) => { loaded=args; return grant; } };
  const consentStore = { loadActiveForRequest: async value => { consentRequest=value; return activeConsent; } };
  const result = await authorize(store, async event => { audited=event; }, request, consentStore);
  assert.deepEqual(loaded,["grant-1","owner-1"]);
  assert.equal(consentRequest.authenticatedOwnerUserId,"owner-1");
  assert.equal(result.allowed,true);
  assert.equal(audited.allowed,true);
});

test("client-supplied owner identity cannot override verified session owner", async () => {
  let loaded;
  const store={loadForOwner:async(...args)=>{loaded=args;return null;}};
  const result=await authorize(store,async()=>{}, {...request,ownerUserId:"attacker"});
  assert.deepEqual(loaded,["grant-1","owner-1"]);
  assert.equal(result.decision.code,"invalid_grant");
});

test("reloads grant and consent for every action so revocation is observed", async () => {
  let revoked=false, reads=0, consentReads=0;
  const store={loadForOwner:async()=>{reads++;return {...grant,revokedAt:revoked?2500:null};}};
  const consentStore={loadActiveForRequest:async()=>{consentReads++;return revoked?null:activeConsent;}};
  assert.equal((await authorize(store,async()=>{},request,consentStore)).allowed,true);
  revoked=true;
  const result=await authorize(store,async()=>{},{...request,now:3000},consentStore);
  assert.equal(reads,2); assert.equal(consentReads,1);
  assert.equal(result.decision.code,"grant_revoked");
});

test("denies absent, expired or revoked consent and audits denial", async () => {
  let audited;
  const store={loadForOwner:async()=>grant};
  const noConsent={loadActiveForRequest:async()=>null};
  const result=await authorize(store,async event=>{audited=event;},request,noConsent);
  assert.equal(result.allowed,false);
  assert.equal(result.decision.code,"consent_required");
  assert.equal(audited.decisionCode,"consent_required");
  assert.equal(audited.allowed,false);
});

test("consent lookup is scoped to the authenticated owner, agent, grant, world, capability and resource", async () => {
  let query;
  const store={loadForOwner:async()=>grant};
  const consentStore={loadActiveForRequest:async value=>{query=value;return activeConsent;}};
  await authorize(store,async()=>{}, {...request,resourceId:"district-7"},consentStore);
  assert.deepEqual(query,{authenticatedOwnerUserId:"owner-1",agentId:"agent-1",grantId:"grant-1",
    worldId:"world-1",capability:"conversation.respond",resourceId:"district-7",now:2000});
});

test("fails closed on consent database failure before audit or action", async () => {
  let audited=false;
  const store={loadForOwner:async()=>grant};
  const broken={loadActiveForRequest:async()=>{throw new Error("consent_database_unavailable");}};
  await assert.rejects(authorize(store,async()=>{audited=true;},request,broken),/consent_database_unavailable/);
  assert.equal(audited,false);
});

test("fails closed when durable audit writer fails", async () => {
  const store={loadForOwner:async()=>grant};
  await assert.rejects(authorize(store,async()=>{throw new Error("audit_unavailable");}),/audit_unavailable/);
});

test("requires authenticated owner before grant or consent lookup", async () => {
  let loaded=false;
  const store={loadForOwner:async()=>{loaded=true;return grant;}};
  await assert.rejects(authorize(store,async()=>{}, {...request,authenticatedOwnerUserId:""}),/verified authenticated owner identity/);
  assert.equal(loaded,false);
});

test("does not query consent when the grant itself is denied", async () => {
  let consentRead=false, audited;
  const store={loadForOwner:async()=>({...grant,revokedAt:1500})};
  const consentStore={loadActiveForRequest:async()=>{consentRead=true;return activeConsent;}};
  const result=await authorize(store,async event=>{audited=event;},request,consentStore);
  assert.equal(result.decision.code,"grant_revoked");
  assert.equal(consentRead,false);
  assert.equal(audited.allowed,false);
});


test("persists an invalid_grant denial when no owner-scoped grant exists", async () => {
  let audited;
  const store = { loadForOwner: async (...args) => {
    assert.deepEqual(args, ["grant-missing", "owner-1"]);
    return null;
  } };
  const result = await authorize(store, async event => { audited = event; }, {
    ...request, grantId: "grant-missing",
  });
  assert.equal(result.allowed, false);
  assert.equal(result.decision.code, "invalid_grant");
  assert.equal(result.auditEvent, audited);
  assert.equal(audited.grantId, "grant-missing");
  assert.equal(audited.ownerUserId, "owner-1");
  assert.equal(audited.allowed, false);
  assert.equal(audited.decisionCode, "invalid_grant");
});

test("fails closed when invalid_grant denial cannot be durably audited", async () => {
  const store = { loadForOwner: async () => null };
  await assert.rejects(
    authorize(store, async () => { throw new Error("audit_unavailable"); }, {
      ...request, grantId: "grant-missing",
    }),
    /audit_unavailable/,
  );
});
