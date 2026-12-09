-- Work Plan 20: immersive advertising and emergency broadcast foundations.
-- Additive only. Apply only after review; never from an API request.
-- Campaigns remain unservable until approval, payment verification and creative moderation succeed.

ALTER TABLE virtual_ad_campaigns
  ADD COLUMN IF NOT EXISTS payment_verified_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS payment_reference TEXT,
  ADD COLUMN IF NOT EXISTS advertiser_category TEXT NOT NULL DEFAULT 'standard_product'
    CHECK (advertiser_category IN (
      'short_promo','standard_product','product_demo',
      'service_explanation','premium_business','exclusive_takeover'
    ));

CREATE TABLE IF NOT EXISTS virtual_ad_displays (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  world_id UUID NOT NULL REFERENCES virtual_worlds(id) ON DELETE CASCADE,
  city_id TEXT NOT NULL CHECK (city_id IN (
    'meridian','solstice','verdant','nexus','aurora',
    'saffron','monsoon','eclipse','origin','atlas'
  )),
  display_key TEXT NOT NULL,
  display_name VARCHAR(140) NOT NULL,
  display_kind TEXT NOT NULL CHECK (display_kind IN (
    'billboard','glass_facade','mall_screen','transit_screen','stadium_screen'
  )),
  placement_tier TEXT NOT NULL DEFAULT 'standard'
    CHECK (placement_tier IN ('standard','premium','landmark')),
  location_key TEXT NOT NULL,
  district_id TEXT,
  width_px INTEGER NOT NULL DEFAULT 1920 CHECK (width_px BETWEEN 256 AND 16384),
  height_px INTEGER NOT NULL DEFAULT 1080 CHECK (height_px BETWEEN 256 AND 16384),
  max_video_seconds INTEGER NOT NULL DEFAULT 180 CHECK (max_video_seconds BETWEEN 1 AND 180),
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  placement_verified_at TIMESTAMPTZ,
  placement_verified_by UUID REFERENCES users(id) ON DELETE SET NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (world_id, display_key),
  UNIQUE (id, world_id)
);
CREATE OR REPLACE FUNCTION enforce_virtual_ad_display_placement_verification()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.enabled = TRUE AND NEW.placement_verified_at IS NULL THEN
    RAISE EXCEPTION 'ad_display_requires_verified_scene_placement'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS virtual_ad_display_placement_guard ON virtual_ad_displays;
CREATE TRIGGER virtual_ad_display_placement_guard
BEFORE INSERT OR UPDATE OF enabled, placement_verified_at
ON virtual_ad_displays
FOR EACH ROW EXECUTE FUNCTION enforce_virtual_ad_display_placement_verification();

CREATE INDEX IF NOT EXISTS virtual_ad_displays_city_idx
  ON virtual_ad_displays(city_id, display_kind, placement_tier)
  WHERE enabled = TRUE;
CREATE INDEX IF NOT EXISTS virtual_ad_displays_world_idx
  ON virtual_ad_displays(world_id, enabled);

CREATE OR REPLACE FUNCTION enforce_virtual_ad_display_city()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  world_city TEXT;
BEGIN
  SELECT city_id INTO world_city FROM virtual_worlds WHERE id = NEW.world_id;
  IF NOT FOUND OR world_city IS DISTINCT FROM NEW.city_id THEN
    RAISE EXCEPTION 'ad_display_city_must_match_world' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS virtual_ad_display_city_guard ON virtual_ad_displays;
CREATE TRIGGER virtual_ad_display_city_guard
BEFORE INSERT OR UPDATE OF world_id, city_id ON virtual_ad_displays
FOR EACH ROW EXECUTE FUNCTION enforce_virtual_ad_display_city();

CREATE TABLE IF NOT EXISTS virtual_ad_creatives (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id UUID NOT NULL REFERENCES virtual_ad_campaigns(id) ON DELETE CASCADE,
  asset_key TEXT NOT NULL,
  media_type TEXT NOT NULL CHECK (media_type IN ('image','video','animation')),
  mime_type TEXT NOT NULL CHECK (mime_type IN (
    'image/jpeg','image/png','image/webp','video/mp4','image/gif'
  )),
  duration_seconds INTEGER,
  slot_duration_seconds INTEGER NOT NULL DEFAULT 10
    CHECK (slot_duration_seconds BETWEEN 5 AND 180),
  has_audio BOOLEAN NOT NULL DEFAULT FALSE,
  captions_asset_key TEXT,
  width_px INTEGER,
  height_px INTEGER,
  file_size_bytes BIGINT CHECK (file_size_bytes IS NULL OR file_size_bytes BETWEEN 1 AND 1073741824),
  moderation_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (moderation_status IN ('pending','approved','rejected','quarantined')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (
    (media_type = 'image' AND mime_type IN ('image/jpeg','image/png','image/webp')
      AND duration_seconds IS NULL AND has_audio = FALSE)
    OR
    (media_type = 'video' AND mime_type = 'video/mp4'
      AND duration_seconds IS NOT NULL AND duration_seconds BETWEEN 1 AND 180)
    OR
    (media_type = 'animation' AND mime_type = 'image/gif'
      AND duration_seconds IS NOT NULL AND duration_seconds BETWEEN 1 AND 180
      AND has_audio = FALSE)
  )
);
CREATE INDEX IF NOT EXISTS virtual_ad_creatives_campaign_idx
  ON virtual_ad_creatives(campaign_id, created_at);
CREATE INDEX IF NOT EXISTS virtual_ad_creatives_review_idx
  ON virtual_ad_creatives(moderation_status, created_at)
  WHERE moderation_status = 'pending';

CREATE OR REPLACE FUNCTION enforce_virtual_ad_creative_duration()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  campaign_category TEXT;
  duration_limit INTEGER;
BEGIN
  SELECT advertiser_category INTO campaign_category
  FROM virtual_ad_campaigns WHERE id = NEW.campaign_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'ad_campaign_not_found' USING ERRCODE = '23503';
  END IF;
  duration_limit := CASE campaign_category
    WHEN 'short_promo' THEN 30
    WHEN 'standard_product' THEN 60
    WHEN 'product_demo' THEN 90
    WHEN 'service_explanation' THEN 90
    WHEN 'premium_business' THEN 120
    WHEN 'exclusive_takeover' THEN 180
    ELSE 0
  END;
  IF NEW.media_type = 'video' AND NEW.duration_seconds > duration_limit THEN
    RAISE EXCEPTION 'ad_video_duration_exceeds_campaign_category_limit'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS virtual_ad_creative_duration_guard ON virtual_ad_creatives;
CREATE TRIGGER virtual_ad_creative_duration_guard
BEFORE INSERT OR UPDATE OF campaign_id, media_type, duration_seconds
ON virtual_ad_creatives
FOR EACH ROW EXECUTE FUNCTION enforce_virtual_ad_creative_duration();

CREATE OR REPLACE FUNCTION enforce_virtual_ad_campaign_category_change()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  creative_duration INTEGER;
  duration_limit INTEGER;
BEGIN
  IF NEW.advertiser_category IS NOT DISTINCT FROM OLD.advertiser_category THEN
    RETURN NEW;
  END IF;
  duration_limit := CASE NEW.advertiser_category
    WHEN 'short_promo' THEN 30
    WHEN 'standard_product' THEN 60
    WHEN 'product_demo' THEN 90
    WHEN 'service_explanation' THEN 90
    WHEN 'premium_business' THEN 120
    WHEN 'exclusive_takeover' THEN 180
    ELSE 0
  END;
  FOR creative_duration IN
    SELECT duration_seconds FROM virtual_ad_creatives
    WHERE campaign_id = NEW.id AND media_type = 'video'
  LOOP
    IF creative_duration > duration_limit THEN
      RAISE EXCEPTION 'campaign_category_change_would_invalidate_existing_video_creative'
        USING ERRCODE = '23514';
    END IF;
  END LOOP;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS virtual_ad_campaign_category_guard ON virtual_ad_campaigns;
CREATE TRIGGER virtual_ad_campaign_category_guard
BEFORE UPDATE OF advertiser_category ON virtual_ad_campaigns
FOR EACH ROW EXECUTE FUNCTION enforce_virtual_ad_campaign_category_change();

CREATE TABLE IF NOT EXISTS virtual_ad_display_bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id UUID NOT NULL REFERENCES virtual_ad_campaigns(id) ON DELETE CASCADE,
  display_id UUID NOT NULL REFERENCES virtual_ad_displays(id) ON DELETE CASCADE,
  creative_id UUID NOT NULL REFERENCES virtual_ad_creatives(id) ON DELETE CASCADE,
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  frequency_weight SMALLINT NOT NULL DEFAULT 1 CHECK (frequency_weight BETWEEN 1 AND 10),
  max_plays_per_hour SMALLINT NOT NULL DEFAULT 12 CHECK (max_plays_per_hour BETWEEN 1 AND 120),
  exclusive_takeover BOOLEAN NOT NULL DEFAULT FALSE,
  status TEXT NOT NULL DEFAULT 'reserved'
    CHECK (status IN ('reserved','active','paused','cancelled','expired')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (ends_at > starts_at),
  UNIQUE (campaign_id, display_id, starts_at)
);
CREATE INDEX IF NOT EXISTS virtual_ad_bookings_display_schedule_idx
  ON virtual_ad_display_bookings(display_id, starts_at, ends_at)
  WHERE status IN ('reserved','active');
CREATE INDEX IF NOT EXISTS virtual_ad_bookings_campaign_idx
  ON virtual_ad_display_bookings(campaign_id, status, starts_at);

CREATE OR REPLACE FUNCTION enforce_virtual_ad_booking_scope()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  campaign_world UUID;
  display_world UUID;
  creative_campaign UUID;
  display_enabled BOOLEAN;
  display_video_limit INTEGER;
  creative_media_type TEXT;
  creative_duration INTEGER;
BEGIN
  SELECT world_id INTO campaign_world FROM virtual_ad_campaigns WHERE id = NEW.campaign_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'ad_campaign_not_found' USING ERRCODE = '23503';
  END IF;
  SELECT world_id, enabled, max_video_seconds
    INTO display_world, display_enabled, display_video_limit
  FROM virtual_ad_displays WHERE id = NEW.display_id;
  IF NOT FOUND OR NOT display_enabled THEN
    RAISE EXCEPTION 'ad_display_not_enabled' USING ERRCODE = '23514';
  END IF;
  SELECT campaign_id, media_type, duration_seconds
    INTO creative_campaign, creative_media_type, creative_duration
  FROM virtual_ad_creatives WHERE id = NEW.creative_id;
  IF NOT FOUND OR creative_campaign IS DISTINCT FROM NEW.campaign_id THEN
    RAISE EXCEPTION 'ad_booking_creative_campaign_mismatch' USING ERRCODE = '23514';
  END IF;
  IF creative_media_type = 'video' AND creative_duration > display_video_limit THEN
    RAISE EXCEPTION 'ad_video_exceeds_display_video_limit' USING ERRCODE = '23514';
  END IF;
  IF campaign_world IS NOT NULL AND campaign_world IS DISTINCT FROM display_world THEN
    RAISE EXCEPTION 'ad_campaign_world_must_match_display_world' USING ERRCODE = '23514';
  END IF;

  -- Serialize bookings per display before checking exclusive takeovers.
  PERFORM 1 FROM virtual_ad_displays WHERE id = NEW.display_id FOR UPDATE;
  IF NEW.status IN ('reserved','active') AND EXISTS (
    SELECT 1 FROM virtual_ad_display_bookings existing
    WHERE existing.display_id = NEW.display_id
      AND existing.id <> NEW.id
      AND existing.status IN ('reserved','active')
      AND (NEW.exclusive_takeover OR existing.exclusive_takeover)
      AND tstzrange(existing.starts_at, existing.ends_at, '[)')
          && tstzrange(NEW.starts_at, NEW.ends_at, '[)')
  ) THEN
    RAISE EXCEPTION 'exclusive_ad_takeover_conflicts_with_existing_booking'
      USING ERRCODE = '23P01';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS virtual_ad_booking_scope_guard ON virtual_ad_display_bookings;
CREATE TRIGGER virtual_ad_booking_scope_guard
BEFORE INSERT OR UPDATE OF campaign_id, display_id, creative_id, starts_at, ends_at, exclusive_takeover, status
ON virtual_ad_display_bookings
FOR EACH ROW EXECUTE FUNCTION enforce_virtual_ad_booking_scope();

CREATE TABLE IF NOT EXISTS virtual_ad_playback_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_key TEXT NOT NULL UNIQUE,
  display_id UUID NOT NULL REFERENCES virtual_ad_displays(id) ON DELETE CASCADE,
  campaign_id UUID NOT NULL REFERENCES virtual_ad_campaigns(id) ON DELETE CASCADE,
  creative_id UUID NOT NULL REFERENCES virtual_ad_creatives(id) ON DELETE CASCADE,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL CHECK (event_type IN (
    'impression','play_started','play_completed','click',
    'audio_unmuted','audio_muted','playback_error'
  )),
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS virtual_ad_playback_display_time_idx
  ON virtual_ad_playback_events(display_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS virtual_ad_playback_campaign_time_idx
  ON virtual_ad_playback_events(campaign_id, occurred_at DESC);

CREATE TABLE IF NOT EXISTS virtual_ad_audio_preferences (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  allow_ad_audio BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS virtual_emergency_broadcasts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_by UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  title VARCHAR(160) NOT NULL,
  message TEXT NOT NULL DEFAULT '',
  target_scope TEXT NOT NULL CHECK (target_scope IN ('one_city','selected_cities','all_cities')),
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK (status IN ('draft','live','ended','cancelled')),
  stream_provider TEXT NOT NULL DEFAULT 'pending'
    CHECK (stream_provider IN ('pending','livekit')),
  stream_room TEXT,
  playback_url TEXT,
  starts_at TIMESTAMPTZ,
  ends_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ,
  CHECK (ends_at IS NULL OR starts_at IS NULL OR ends_at > starts_at),
  CHECK (status <> 'live' OR (stream_provider = 'livekit' AND starts_at IS NOT NULL AND stream_room IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS virtual_emergency_broadcast_status_idx
  ON virtual_emergency_broadcasts(status, starts_at DESC);

CREATE TABLE IF NOT EXISTS virtual_emergency_broadcast_targets (
  broadcast_id UUID NOT NULL REFERENCES virtual_emergency_broadcasts(id) ON DELETE CASCADE,
  city_id TEXT NOT NULL CHECK (city_id IN (
    'meridian','solstice','verdant','nexus','aurora',
    'saffron','monsoon','eclipse','origin','atlas'
  )),
  district_id TEXT NOT NULL DEFAULT '*',
  PRIMARY KEY (broadcast_id, city_id, district_id)
);
CREATE INDEX IF NOT EXISTS virtual_emergency_broadcast_targets_city_idx
  ON virtual_emergency_broadcast_targets(city_id, broadcast_id);

CREATE TABLE IF NOT EXISTS virtual_emergency_broadcast_audit (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  broadcast_id UUID REFERENCES virtual_emergency_broadcasts(id) ON DELETE SET NULL,
  actor_user_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  action TEXT NOT NULL CHECK (action IN (
    'created','targeted','started','ended','cancelled','stream_failed'
  )),
  detail JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS virtual_emergency_broadcast_audit_broadcast_idx
  ON virtual_emergency_broadcast_audit(broadcast_id, created_at DESC);

CREATE OR REPLACE VIEW virtual_ad_servable_playlist AS
SELECT
  b.id AS booking_id, d.id AS display_id, d.world_id, d.city_id, d.display_key,
  c.id AS campaign_id, c.advertiser_user_id,
  cr.id AS creative_id, cr.asset_key, cr.media_type, cr.mime_type,
  cr.duration_seconds, cr.slot_duration_seconds, cr.has_audio,
  cr.captions_asset_key, b.frequency_weight, b.max_plays_per_hour,
  b.exclusive_takeover, b.starts_at, b.ends_at
FROM virtual_ad_display_bookings b
JOIN virtual_ad_displays d ON d.id = b.display_id
JOIN virtual_ad_campaigns c ON c.id = b.campaign_id
JOIN virtual_ad_creatives cr ON cr.id = b.creative_id
WHERE d.enabled = TRUE
  AND b.status = 'active'
  AND b.starts_at <= NOW() AND b.ends_at > NOW()
  AND c.status = 'active'
  AND c.review_status = 'approved'
  AND c.payment_verified_at IS NOT NULL
  AND cr.moderation_status = 'approved';

CREATE OR REPLACE FUNCTION enforce_virtual_ad_campaign_activation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.status = 'active' AND
     (NEW.review_status IS DISTINCT FROM 'approved' OR NEW.payment_verified_at IS NULL) THEN
    RAISE EXCEPTION 'ad_campaign_requires_approval_and_verified_payment'
      USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS virtual_ad_campaign_activation_guard ON virtual_ad_campaigns;
CREATE TRIGGER virtual_ad_campaign_activation_guard
BEFORE INSERT OR UPDATE OF status, review_status, payment_verified_at
ON virtual_ad_campaigns
FOR EACH ROW EXECUTE FUNCTION enforce_virtual_ad_campaign_activation();

-- Emergency target scope, administrator authorization, live-stream publication,
-- and notification fan-out are enforced by server routes and the stream provider.
-- This schema records target snapshots and an immutable administrative audit trail.
