import {
  authorizeAgentAction,
  createAgentAuthorizationAuditEvent,
  type AgentAuthorizationGrant,
  type AgentActionRequest,
  type AgentAuthorizationDecision,
  type AgentAuthorizationAuditEvent,
} from "./agent-authorization.js";
import {
  IntelligenceProviderRegistry,
  type TextGenerationRequest,
  type ProviderExecution,
} from "./intelligence-provider.js";

export interface AuthorizedAgentTextRequest {
  /** Must durably append the decision before any provider side effect is allowed. */
  auditWriter: (event: AgentAuthorizationAuditEvent) => Promise<void>;
  grant: AgentAuthorizationGrant;
  action: AgentActionRequest;
  now: number;
  messages: TextGenerationRequest["messages"];
  maxOutputTokens: number;
  preferredProviderIds?: readonly string[];
  allowedProviderIds?: readonly string[];
  allowedProcessingRegions?: readonly string[];
  requireNoTraining?: boolean;
  requireZeroRetention?: boolean;
  signal?: AbortSignal;
}

export type AuthorizedAgentTextResult =
  | {
      authorized: false;
      decision: Extract<AgentAuthorizationDecision, { allowed: false }>;
      auditEvent?: AgentAuthorizationAuditEvent;
    }
  | {
      authorized: true;
      decision: Extract<AgentAuthorizationDecision, { allowed: true }>;
      execution: ProviderExecution;
      auditEvent: AgentAuthorizationAuditEvent;
    };

export class AgentAuthorizationError extends Error {
  readonly decision: Extract<AgentAuthorizationDecision, { allowed: false }>;

  constructor(decision: Extract<AgentAuthorizationDecision, { allowed: false }>) {
    super(`AI agent action denied: ${decision.code}`);
    this.name = "AgentAuthorizationError";
    this.decision = decision;
  }
}

/**
 * The first in-process composition point for UCENO's provider router and
 * deny-by-default agent policy. The caller must authenticate the owner and
 * load the grant from a trusted source before calling this function.
 *
 * This is not an HTTP/WebSocket enforcement boundary and must not be exposed
 * as one until trusted authentication, grant persistence and revocation
 * propagation are implemented.
 */
export async function generateAuthorizedAgentText(
  registry: IntelligenceProviderRegistry,
  request: AuthorizedAgentTextRequest,
): Promise<AuthorizedAgentTextResult> {
  if (request.action.capability !== "conversation.respond") {
    throw new TypeError("Text generation requires the conversation.respond capability.");
  }

  const decision = authorizeAgentAction(request.grant, request.action, request.now);
  if (!decision.allowed) {
    if (decision.code === "invalid_grant") {
      return { authorized: false, decision };
    }
    const auditEvent = createAgentAuthorizationAuditEvent(
      request.grant, request.action, decision, request.now,
    );
    await request.auditWriter(auditEvent);
    return { authorized: false, decision, auditEvent };
  }

  const auditEvent = createAgentAuthorizationAuditEvent(
    request.grant, request.action, decision, request.now,
  );
  // Fail closed: no model/provider call if the audit sink cannot confirm persistence.
  await request.auditWriter(auditEvent);
  const execution = await registry.generateText({
    messages: request.messages,
    maxOutputTokens: request.maxOutputTokens,
    preferredProviderIds: request.preferredProviderIds,
    allowedProviderIds: request.allowedProviderIds,
    allowedProcessingRegions: request.allowedProcessingRegions,
    requireNoTraining: request.requireNoTraining,
    requireZeroRetention: request.requireZeroRetention,
    signal: request.signal,
  });

  return { authorized: true, decision, execution, auditEvent };
}

import {
  authorizeAuthenticatedAgentRequest,
  type AuthenticatedAgentRequest,
} from "./agent-request-authorization.js";
import type { AgentPermissionGrantStore } from "./agent-grants-postgres.js";
import type { AgentConsentStore } from "./agent-consent-postgres.js";

export interface AuthenticatedAgentTextRequest extends AuthenticatedAgentRequest {
  messages: TextGenerationRequest["messages"];
  maxOutputTokens: number;
  preferredProviderIds?: readonly string[];
  allowedProviderIds?: readonly string[];
  allowedProcessingRegions?: readonly string[];
  requireNoTraining?: boolean;
  requireZeroRetention?: boolean;
  signal?: AbortSignal;
}

export type AuthenticatedAgentTextResult =
  | { authorized: false; decision: Extract<AgentAuthorizationDecision, { allowed: false }>; auditEvent?: AgentAuthorizationAuditEvent }
  | { authorized: true; decision: Extract<AgentAuthorizationDecision, { allowed: true }>; execution: ProviderExecution; auditEvent: AgentAuthorizationAuditEvent };

/**
 * Production-oriented in-process composition: reload grant, require explicit
 * consent, durably audit, and only then invoke the provider registry.
 * The caller must pass owner identity from a verified server session.
 * This function is not an HTTP authentication mechanism.
 */
export async function generateAuthenticatedAgentText(
  registry: IntelligenceProviderRegistry,
  grantStore: AgentPermissionGrantStore,
  consentStore: AgentConsentStore,
  auditWriter: (event: AgentAuthorizationAuditEvent) => Promise<void>,
  request: AuthenticatedAgentTextRequest,
): Promise<AuthenticatedAgentTextResult> {
  if (request.capability !== "conversation.respond") {
    throw new TypeError("Text generation requires the conversation.respond capability.");
  }
  const authorization = await authorizeAuthenticatedAgentRequest(
    grantStore, consentStore, auditWriter, request,
  );
  if (!authorization.allowed) {
    return { authorized: false, decision: authorization.decision, auditEvent: authorization.auditEvent };
  }
  const execution = await registry.generateText({
    messages: request.messages,
    maxOutputTokens: request.maxOutputTokens,
    preferredProviderIds: request.preferredProviderIds,
    allowedProviderIds: request.allowedProviderIds,
    allowedProcessingRegions: request.allowedProcessingRegions,
    requireNoTraining: request.requireNoTraining,
    requireZeroRetention: request.requireZeroRetention,
    signal: request.signal,
  });
  return { authorized: true, decision: authorization.decision, execution, auditEvent: authorization.auditEvent };
}
