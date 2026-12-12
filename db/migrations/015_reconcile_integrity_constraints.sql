-- Reconcile three integrity constraints found missing in the production catalog.
-- Apply only after reviewing the current target database and confirming these
-- constraint names are still absent. Existing rows are checked by VALIDATE.
-- This migration does not replay migrations 008 or 010 and does not alter data.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.stories'::regclass
      AND conname = 'stories_media_type_check'
  ) THEN
    ALTER TABLE public.stories
      ADD CONSTRAINT stories_media_type_check
      CHECK (media_type IS NULL OR media_type = 'image') NOT VALID;
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.stories'::regclass
      AND conname = 'stories_media_url_pair_check'
  ) THEN
    ALTER TABLE public.stories
      ADD CONSTRAINT stories_media_url_pair_check
      CHECK (
        (media_url IS NULL AND media_type IS NULL)
        OR (media_url IS NOT NULL AND media_type IS NOT NULL)
      ) NOT VALID;
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conrelid = 'public.users'::regclass
      AND conname = 'users_account_type_check'
  ) THEN
    ALTER TABLE public.users
      ADD CONSTRAINT users_account_type_check
      CHECK (account_type IN ('person', 'page')) NOT VALID;
  END IF;
END
$$;

-- Validate each rule against all existing rows. Any violation aborts the
-- migration; resolve data through an approved remediation before retrying.
ALTER TABLE public.stories
  VALIDATE CONSTRAINT stories_media_type_check;
ALTER TABLE public.stories
  VALIDATE CONSTRAINT stories_media_url_pair_check;
ALTER TABLE public.users
  VALIDATE CONSTRAINT users_account_type_check;
