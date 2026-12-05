-- One-time consumption records for short-lived Social-to-agent-runtime assertions.
CREATE TABLE IF NOT EXISTS virtual_world_agent_session_assertion_replays (
  assertion_id UUID PRIMARY KEY,
  owner_user_id UUID NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  consumed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (expires_at > consumed_at)
);
CREATE INDEX IF NOT EXISTS virtual_world_agent_session_assertion_replays_expiry_idx
  ON virtual_world_agent_session_assertion_replays (expires_at);
REVOKE UPDATE, DELETE, TRUNCATE ON TABLE virtual_world_agent_session_assertion_replays FROM PUBLIC;
