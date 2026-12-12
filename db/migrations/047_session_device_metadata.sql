-- Persist only coarse device/browser categories; never store raw User-Agent strings.
ALTER TABLE user_sessions
  ADD COLUMN IF NOT EXISTS device_label VARCHAR(40);

ALTER TABLE user_sessions
  ADD CONSTRAINT user_sessions_device_label_allowed
  CHECK (device_label IS NULL OR device_label IN (
    'mobile_chrome', 'mobile_edge', 'mobile_firefox', 'mobile_safari', 'mobile_other',
    'desktop_chrome', 'desktop_edge', 'desktop_firefox', 'desktop_safari', 'desktop_other',
    'unknown'
  ));

COMMENT ON COLUMN user_sessions.device_label IS
  'Coarse browser/device category derived from an untrusted User-Agent; not an authentication factor.';
