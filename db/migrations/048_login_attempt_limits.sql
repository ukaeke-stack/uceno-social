-- Database-backed throttling for repeated failed sign-in attempts.
-- One row per normalized account identifier; no raw email/phone is retained.
CREATE TABLE IF NOT EXISTS login_attempt_limits (
  identifier_hash CHAR(64) PRIMARY KEY,
  attempts INTEGER NOT NULL DEFAULT 0 CHECK (attempts >= 0),
  window_started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  blocked_until TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS login_attempt_limits_updated_idx
  ON login_attempt_limits (updated_at);

COMMENT ON TABLE login_attempt_limits IS
  'Short-lived failed-login counters keyed by SHA-256 of normalized identifier; not an authentication factor.';
