-- Keep the append-only audit schema aligned with the authorization decision union.
-- Consent is an independent mandatory gate and its denial must be auditable.
ALTER TABLE virtual_world_agent_authorization_audit
  DROP CONSTRAINT IF EXISTS virtual_world_agent_authorization_audit_decision_code_check;

ALTER TABLE virtual_world_agent_authorization_audit
  ADD CONSTRAINT virtual_world_agent_authorization_audit_decision_code_check
  CHECK (decision_code IN (
    'authorized', 'invalid_grant', 'grant_revoked', 'grant_not_yet_valid',
    'grant_expired', 'agent_mismatch', 'owner_mismatch', 'capability_not_granted',
    'world_not_granted', 'resource_not_granted', 'consent_required'
  ));
