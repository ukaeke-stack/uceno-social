-- Append-only authorization decision audit records for delegated UCENO agents.
-- Configure the deployed gateway role for INSERT/SELECT only; do not grant mutation privileges.
CREATE TABLE IF NOT EXISTS virtual_world_agent_authorization_audit (
  id BIGSERIAL PRIMARY KEY,
  event_type TEXT NOT NULL CHECK (event_type = 'agent.action.authorization'),
  grant_id TEXT NOT NULL CHECK (length(grant_id) BETWEEN 1 AND 256),
  agent_id TEXT NOT NULL CHECK (length(agent_id) BETWEEN 1 AND 256),
  owner_user_id TEXT NOT NULL CHECK (length(owner_user_id) BETWEEN 1 AND 256),
  capability TEXT NOT NULL CHECK (capability IN (
    'conversation.respond', 'avatar.animate', 'world.read', 'world.interact',
    'world.navigate', 'commerce.quote', 'commerce.purchase', 'social.message', 'social.call'
  )),
  world_id TEXT NOT NULL CHECK (length(world_id) BETWEEN 1 AND 256),
  resource_id TEXT CHECK (resource_id IS NULL OR length(resource_id) BETWEEN 1 AND 256),
  allowed BOOLEAN NOT NULL,
  decision_code TEXT NOT NULL CHECK (decision_code IN (
    'authorized', 'invalid_grant', 'grant_revoked', 'grant_not_yet_valid',
    'grant_expired', 'agent_mismatch', 'owner_mismatch', 'capability_not_granted',
    'world_not_granted', 'resource_not_granted'
  )),
  occurred_at TIMESTAMPTZ NOT NULL,
  stored_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS virtual_world_agent_authorization_audit_owner_time_idx
  ON virtual_world_agent_authorization_audit (owner_user_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS virtual_world_agent_authorization_audit_grant_time_idx
  ON virtual_world_agent_authorization_audit (grant_id, occurred_at DESC);

-- Prevent default PUBLIC roles from mutating historical decisions.
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE virtual_world_agent_authorization_audit FROM PUBLIC;
