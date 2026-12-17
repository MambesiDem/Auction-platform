-- Variants (sizes, colours) are separate listings that share a group id.
ALTER TABLE product_listings ADD COLUMN IF NOT EXISTS variant_group_id uuid;
ALTER TABLE product_listings ADD COLUMN IF NOT EXISTS variant_label varchar(80);
CREATE INDEX IF NOT EXISTS idx_product_listings_variant_group ON product_listings (variant_group_id);
