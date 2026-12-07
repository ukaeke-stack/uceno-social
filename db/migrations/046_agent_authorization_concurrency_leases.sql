-- Shared expiring leases for agent authorization concurrency admission.
-- Each HTTP request holds one global slot and one TCP-peer slot.
CREATE TABLE IF NOT EXISTS virtual_world_agent_authorization_concurrency_leases (
  lease_id uuid NOT NULL,
  scope_key text NOT NULL CHECK (scope_key ~ '^[a-f0-9]{64}$'),
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY (lease_id, scope_key)
);

CREATE INDEX IF NOT EXISTS virtual_world_agent_authorization_concurrency_leases_scope_expiry_idx
  ON virtual_world_agent_authorization_concurrency_leases (scope_key, expires_at);

CREATE INDEX IF NOT EXISTS virtual_world_agent_authorization_concurrency_leases_expiry_idx
  ON virtual_world_agent_authorization_concurrency_leases (expires_at);

COMMENT ON TABLE virtual_world_agent_authorization_concurrency_leases IS
  'Short-lived global and per-peer authorization concurrency leases; scope keys are keyed HMAC hashes.';
