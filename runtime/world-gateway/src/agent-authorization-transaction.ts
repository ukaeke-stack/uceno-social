import postgres from "postgres";
import { authorizeAgentAction, createAgentAuthorizationAuditEvent, type AgentAuthorizationAuditEvent, type AgentAuthorizationDecision, type AgentCapability } from "./agent-authorization.js";
import type { AuthenticatedAgentDecision, AuthenticatedAgentRequest } from "./agent-request-authorization.js";
type GrantRow = { grantId:string; agentId:string; ownerUserId:string; worldIds:string[]; capabilities:AgentCapability[]; resourceIds:string[]|null; issuedAt:Date|string; expiresAt:Date|string; revokedAt:Date|string|null };
type ConsentRow = { consentId:string };
const millis = (v:Date|string) => new Date(v).getTime();
/** Locks grant then consent, evaluates and audits inside one PostgreSQL transaction. */
export function createPostgresTransactionalAgentAuthorizer(sql:ReturnType<typeof postgres>):(request:AuthenticatedAgentRequest,signal?:AbortSignal)=>Promise<AuthenticatedAgentDecision>{
 return async (request,signal) => {
  if(!request || typeof request.authenticatedOwnerUserId!=="string" || !request.authenticatedOwnerUserId.trim()) throw new TypeError("A verified authenticated owner identity is required.");
  signal?.throwIfAborted();
  return sql.begin(async tx => {
   signal?.throwIfAborted();
   const rows = await tx`SELECT grant_id AS "grantId", agent_id AS "agentId", owner_user_id AS "ownerUserId", world_ids AS "worldIds", capabilities, resource_ids AS "resourceIds", issued_at AS "issuedAt", expires_at AS "expiresAt", revoked_at AS "revokedAt" FROM virtual_world_agent_permission_grants WHERE grant_id = ${request.grantId} AND owner_user_id = ${request.authenticatedOwnerUserId} FOR UPDATE` as GrantRow[];
   signal?.throwIfAborted();
   const row=rows[0];
   const action={agentId:request.agentId,ownerUserId:request.authenticatedOwnerUserId,capability:request.capability,worldId:request.worldId,...(request.resourceId===undefined?{}:{resourceId:request.resourceId})};
   let decision:AgentAuthorizationDecision;
   let identity:{grantId:string;agentId:string;ownerUserId:string};
   if(!row){ decision={allowed:false,code:"invalid_grant"}; identity={grantId:request.grantId,agentId:request.agentId,ownerUserId:request.authenticatedOwnerUserId}; }
   else {
    const grant={grantId:row.grantId,agentId:row.agentId,ownerUserId:row.ownerUserId,worldIds:row.worldIds,capabilities:row.capabilities,...(row.resourceIds===null?{}:{resourceIds:row.resourceIds}),issuedAt:millis(row.issuedAt),expiresAt:millis(row.expiresAt),revokedAt:row.revokedAt===null?null:millis(row.revokedAt)};
    identity=grant; decision=authorizeAgentAction(grant,action,request.now);
    if(decision.allowed){
     const consents=await tx`SELECT consent_id AS "consentId" FROM virtual_world_agent_consents WHERE owner_user_id=${request.authenticatedOwnerUserId} AND agent_id=${request.agentId} AND grant_id=${request.grantId} AND world_id=${request.worldId} AND ${request.capability}=ANY(capabilities) AND granted_at<=to_timestamp(${request.now}/1000.0) AND expires_at>to_timestamp(${request.now}/1000.0) AND revoked_at IS NULL AND (resource_ids IS NULL OR (${request.resourceId??""}<>'' AND ${request.resourceId??""}=ANY(resource_ids))) ORDER BY granted_at DESC, consent_id ASC LIMIT 1 FOR UPDATE` as ConsentRow[];
     signal?.throwIfAborted(); if(!consents[0]) decision={allowed:false,code:"consent_required"};
    }
   }
   const event:AgentAuthorizationAuditEvent=createAgentAuthorizationAuditEvent(identity,action,decision,request.now);
   signal?.throwIfAborted();
   await tx`INSERT INTO virtual_world_agent_authorization_audit (event_type,grant_id,agent_id,owner_user_id,capability,world_id,resource_id,allowed,decision_code,occurred_at) VALUES (${event.eventType},${event.grantId},${event.agentId},${event.ownerUserId},${event.capability},${event.worldId},${event.resourceId??null},${event.allowed},${event.decisionCode},to_timestamp(${event.occurredAt}/1000.0))`;
   signal?.throwIfAborted();
   return decision.allowed?{allowed:true,decision,auditEvent:event}:{allowed:false,decision,auditEvent:event};
  });
 };
}
