ALTER TABLE auction_items ADD COLUMN IF NOT EXISTS product_listing_id uuid;
ALTER TABLE auction_items ADD COLUMN IF NOT EXISTS stock_branch_id uuid;
ALTER TABLE auction_items ADD COLUMN IF NOT EXISTS stock_committed boolean NOT NULL DEFAULT false;
ALTER TABLE stock_movements ADD COLUMN IF NOT EXISTS auction_id uuid;
