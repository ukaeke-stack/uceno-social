-- Add privacy-minimized device metadata for authenticated session inventory.
-- Apply after 046_user_sessions.sql and before deploying the session inventory endpoint.
ALTER TABLE user_sessions
  ADD COLUMN IF NOT EXISTS user_agent TEXT;

COMMENT ON COLUMN user_sessions.user_agent IS
  'Browser-provided User-Agent captured at session creation; do not use as an authentication factor.';
