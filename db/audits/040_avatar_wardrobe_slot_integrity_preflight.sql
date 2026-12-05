-- Read-only preflight for migration 040_avatar_wardrobe_slot_integrity.sql.
-- Run this against the target database BEFORE applying migration 040.
-- Do not edit rows automatically: mismatches require an explicit repair decision.

-- 1. Summary: the mismatch count must be zero before validating the new FK.
SELECT
  COUNT(*)::BIGINT AS equipped_rows,
  COUNT(*) FILTER (WHERE item.slot IS NULL)::BIGINT AS missing_catalogue_rows,
  COUNT(*) FILTER (
    WHERE item.slot IS NOT NULL AND equipped.slot <> item.slot
  )::BIGINT AS slot_mismatches
FROM user_avatar_wardrobe_equipped AS equipped
LEFT JOIN avatar_wardrobe_items AS item
  ON item.item_id = equipped.item_id;

-- 2. Detail: inspect every row that would violate the composite FK.
-- Expected result: zero rows.
SELECT
  equipped.user_id,
  equipped.item_id,
  equipped.slot AS equipped_slot,
  item.slot AS catalogue_slot,
  equipped.equipped_at
FROM user_avatar_wardrobe_equipped AS equipped
LEFT JOIN avatar_wardrobe_items AS item
  ON item.item_id = equipped.item_id
WHERE item.item_id IS NULL
   OR equipped.slot <> item.slot
ORDER BY equipped.user_id, equipped.slot, equipped.item_id;

-- Apply migration 040 only after the detail query returns zero rows.
-- After applying it, validate historical rows separately:
-- ALTER TABLE user_avatar_wardrobe_equipped
--   VALIDATE CONSTRAINT user_avatar_wardrobe_equipped_catalogue_slot_fk;
