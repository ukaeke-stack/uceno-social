-- Enforce that an equipped wardrobe item's stored slot matches its catalogue slot.
-- NOT VALID preserves migration safety if legacy rows need a one-time audit;
-- PostgreSQL still enforces this FK for all new inserts and updates immediately.
ALTER TABLE avatar_wardrobe_items
  ADD CONSTRAINT avatar_wardrobe_items_item_slot_unique
  UNIQUE (item_id, slot);

ALTER TABLE user_avatar_wardrobe_equipped
  ADD CONSTRAINT user_avatar_wardrobe_equipped_catalogue_slot_fk
  FOREIGN KEY (item_id, slot)
  REFERENCES avatar_wardrobe_items (item_id, slot)
  ON DELETE CASCADE
  NOT VALID;
