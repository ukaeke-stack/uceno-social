-- Reconcile three integrity constraints found missing in the production catalog.
-- Apply only after reviewing the target database and confirming all three names
-- are absent. The transaction ensures a failed validation rolls back the change.
-- This migration does not replay migrations 008 or 010 and does not alter data.

BEGIN;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.stories'::regclass
      AND conname IN ('stories_media_type_check', 'stories_media_url_pair_check')
  ) OR EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.users'::regclass
      AND conname = 'users_account_type_check'
  ) THEN
    RAISE EXCEPTION
      'A target constraint name already exists; inspect its definition and migration history before applying this migration';
  END IF;
END
$$;

-- Add as NOT VALID first, then explicitly validate against existing rows.
ALTER TABLE public.stories
  ADD CONSTRAINT stories_media_type_check
  CHECK (media_type IS NULL OR media_type = 'image') NOT VALID;

ALTER TABLE public.stories
  ADD CONSTRAINT stories_media_url_pair_check
  CHECK (
    (media_url IS NULL AND media_type IS NULL)
    OR (media_url IS NOT NULL AND media_type IS NOT NULL)
  ) NOT VALID;

ALTER TABLE public.users
  ADD CONSTRAINT users_account_type_check
  CHECK (account_type IN ('person', 'page')) NOT VALID;

ALTER TABLE public.stories
  VALIDATE CONSTRAINT stories_media_type_check;
ALTER TABLE public.stories
  VALIDATE CONSTRAINT stories_media_url_pair_check;
ALTER TABLE public.users
  VALIDATE CONSTRAINT users_account_type_check;

COMMIT;
