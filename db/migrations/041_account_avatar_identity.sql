-- Account-level default avatar identity, shared across all UCENO worlds.
-- The catalogue starts empty. Only reviewed, licensed, imported character assets
-- may be inserted and enabled by the release process.
CREATE TABLE IF NOT EXISTS avatar_character_catalog (
  character_id TEXT PRIMARY KEY
    CHECK (character_id ~ '^[a-z0-9][a-z0-9_-]{1,63}$'),
  display_name VARCHAR(80) NOT NULL
    CHECK (length(display_name) BETWEEN 1 AND 80),
  asset_key TEXT NOT NULL
    CHECK (asset_key ~ '^[A-Za-z0-9_/-]{1,160}
  asset_version INTEGER NOT NULL DEFAULT 1
    CHECK (asset_version > 0),
  rig_profile TEXT NOT NULL
    CHECK (rig_profile ~ '^[a-z0-9][a-z0-9_.-]{1,63}$'),
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Match the enabled-character listing order without scanning disabled entries.
CREATE INDEX IF NOT EXISTS avatar_character_catalog_enabled_name_idx
  ON avatar_character_catalog (display_name, character_id)
  WHERE enabled = TRUE;

CREATE TABLE IF NOT EXISTS user_avatar_identity (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  character_id TEXT NOT NULL
    REFERENCES avatar_character_catalog(character_id) ON DELETE RESTRICT,
  version BIGINT NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS user_avatar_identity_character_idx
  ON user_avatar_identity(character_id);
)
    CHECK (asset_key !~ '(^|/)\\.\\.?(/|$)')
    CHECK (asset_key !~ '//|^/|/
  asset_version INTEGER NOT NULL DEFAULT 1
    CHECK (asset_version > 0),
  rig_profile TEXT NOT NULL
    CHECK (rig_profile ~ '^[a-z0-9][a-z0-9_.-]{1,63}$'),
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS avatar_character_catalog_enabled_idx
  ON avatar_character_catalog (character_id)
  WHERE enabled = TRUE;

CREATE TABLE IF NOT EXISTS user_avatar_identity (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  character_id TEXT NOT NULL
    REFERENCES avatar_character_catalog(character_id) ON DELETE RESTRICT,
  version BIGINT NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS user_avatar_identity_character_idx
  ON user_avatar_identity(character_id);
),
  asset_version INTEGER NOT NULL DEFAULT 1
    CHECK (asset_version > 0),
  rig_profile TEXT NOT NULL
    CHECK (rig_profile ~ '^[a-z0-9][a-z0-9_.-]{1,63}$'),
  enabled BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS avatar_character_catalog_enabled_idx
  ON avatar_character_catalog (character_id)
  WHERE enabled = TRUE;

CREATE TABLE IF NOT EXISTS user_avatar_identity (
  user_id UUID PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  character_id TEXT NOT NULL
    REFERENCES avatar_character_catalog(character_id) ON DELETE RESTRICT,
  version BIGINT NOT NULL DEFAULT 1 CHECK (version > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS user_avatar_identity_character_idx
  ON user_avatar_identity(character_id);
