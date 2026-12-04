-- Persistent, owner-scoped permissions for delegated UCENO AI agents.
-- The owner_user_id must come from an authenticated server-side identity, never request JSON.
CREATE TABLE IF NOT EXISTS virtual_world_agent_permission_grants (
  grant_id TEXT PRIMARY KEY CHECK (length(grant_id) BETWEEN 1 AND 256),
  agent_id TEXT NOT NULL CHECK (length(agent_id) BETWEEN 1 AND 256),
  owner_user_id TEXT NOT NULL CHECK (length(owner_user_id) BETWEEN 1 AND 256),
  world_ids TEXT[] NOT NULL CHECK (cardinality(world_ids) > 0),
  capabilities TEXT[] NOT NULL CHECK (cardinality(capabilities) > 0),
  resource_ids TEXT[],
  issued_at TIMESTAMPTZ NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (expires_at > issued_at),
  CHECK (revoked_at IS NULL OR revoked_at >= issued_at),
  CHECK (array_position(world_ids, NULL) IS NULL),
  CHECK (array_position(capabilities, NULL) IS NULL),
  CHECK (resource_ids IS NULL OR array_position(resource_ids, NULL) IS NULL)
);
CREATE INDEX IF NOT EXISTS virtual_world_agent_grants_owner_agent_idx
  ON virtual_world_agent_permission_grants (owner_user_id, agent_id);
CREATE INDEX IF NOT EXISTS virtual_world_agent_grants_active_expiry_idx
  ON virtual_world_agent_permission_grants (expires_at)
  WHERE revoked_at IS NULL;

-- Avoid granting blanket mutation rights to PUBLIC. Configure the gateway role
-- explicitly: SELECT/INSERT plus UPDATE(revoked_at) only, using authenticated owner scope.
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE virtual_world_agent_permission_grants FROM PUBLIC;
