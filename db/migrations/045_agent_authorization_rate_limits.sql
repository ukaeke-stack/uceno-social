-- Shared fixed-window admission control for agent authorization requests.
-- Persist only a keyed HMAC of the TCP peer address; never store raw IP addresses.
CREATE TABLE IF NOT EXISTS virtual_world_agent_authorization_rate_limits (
  peer_key_hash text PRIMARY KEY
    CHECK (peer_key_hash ~ '^[a-f0-9]{64}$'),
  window_started_at timestamptz NOT NULL,
  request_count integer NOT NULL
    CHECK (request_count BETWEEN 1 AND 31),
  updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS virtual_world_agent_authorization_rate_limits_updated_at_idx
  ON virtual_world_agent_authorization_rate_limits (updated_at);

COMMENT ON TABLE virtual_world_agent_authorization_rate_limits IS
  'Short-lived shared admission counters keyed by HMAC-SHA256 of TCP peer address; contains no raw network address.';
