-- Places inside a branch where stock is kept before it is ready to sell.
CREATE TABLE IF NOT EXISTS storage_areas (
    id                uuid PRIMARY KEY,
    seller_profile_id uuid         NOT NULL,
    branch_id         uuid         NOT NULL REFERENCES store_locations (id),
    name              varchar(60)  NOT NULL,
    status            varchar(20)  NOT NULL,
    created_at        timestamp    NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_storage_areas_branch ON storage_areas (branch_id);

-- How many units of one product sit in one storage area. These units are not for sale.
CREATE TABLE IF NOT EXISTS product_storage_stock (
    id                 uuid PRIMARY KEY,
    product_listing_id uuid    NOT NULL REFERENCES product_listings (id),
    storage_area_id    uuid    NOT NULL REFERENCES storage_areas (id),
    quantity           integer NOT NULL CHECK (quantity >= 0),
    CONSTRAINT uq_product_storage UNIQUE (product_listing_id, storage_area_id)
);

CREATE INDEX IF NOT EXISTS idx_product_storage_area ON product_storage_stock (storage_area_id);

-- History lines for stock that changed inside a storage area, and receipts that went into one.
ALTER TABLE stock_movements ADD COLUMN IF NOT EXISTS storage_area_id uuid;
ALTER TABLE stock_receipts ADD COLUMN IF NOT EXISTS storage_area_id uuid;
