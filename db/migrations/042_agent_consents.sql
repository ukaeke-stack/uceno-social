-- Explicit owner consent is separate from an agent permission grant.
-- Existing grants do not imply consent. Runtime must require an active matching row.
CREATE TABLE IF NOT EXISTS virtual_world_agent_consents (
  consent_id TEXT PRIMARY KEY CHECK (length(consent_id) BETWEEN 1 AND 256),
  owner_user_id TEXT NOT NULL CHECK (length(owner_user_id) BETWEEN 1 AND 256),
  agent_id TEXT NOT NULL CHECK (length(agent_id) BETWEEN 1 AND 256),
  grant_id TEXT NOT NULL REFERENCES virtual_world_agent_permission_grants(grant_id),
  world_id TEXT NOT NULL CHECK (length(world_id) BETWEEN 1 AND 256),
  capabilities TEXT[] NOT NULL CHECK (cardinality(capabilities) > 0),
  resource_ids TEXT[],
  consent_version INTEGER NOT NULL CHECK (consent_version > 0),
  granted_at TIMESTAMPTZ NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (expires_at > granted_at),
  CHECK (revoked_at IS NULL OR revoked_at >= granted_at),
  CHECK (array_position(capabilities, NULL) IS NULL),
  CHECK (resource_ids IS NULL OR array_position(resource_ids, NULL) IS NULL)
);
CREATE INDEX IF NOT EXISTS virtual_world_agent_consents_owner_agent_idx
  ON virtual_world_agent_consents (owner_user_id, agent_id, grant_id);
CREATE INDEX IF NOT EXISTS virtual_world_agent_consents_active_expiry_idx
  ON virtual_world_agent_consents (expires_at) WHERE revoked_at IS NULL;
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE virtual_world_agent_consents FROM PUBLIC;
