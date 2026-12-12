-- Store only keyed hashes of normalized login identifiers; never persist raw email or phone values.
CREATE TABLE IF NOT EXISTS login_attempt_buckets (
  identifier_hash CHAR(64) PRIMARY KEY,
  window_started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  blocked_until TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS login_attempt_buckets_updated_idx ON login_attempt_buckets (updated_at);
