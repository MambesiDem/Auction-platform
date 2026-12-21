-- Barcodes that identify a product. A seller can use the manufacturer's code or one made here.
-- The same code can belong to different sellers, but only once inside one seller's catalogue.
CREATE TABLE IF NOT EXISTS product_barcodes (
    id                 uuid PRIMARY KEY,
    seller_profile_id  uuid         NOT NULL,
    product_listing_id uuid         NOT NULL REFERENCES product_listings (id),
    code               varchar(48)  NOT NULL,
    internal           boolean      NOT NULL DEFAULT false,
    created_at         timestamp    NOT NULL,
    CONSTRAINT uq_barcode_per_seller UNIQUE (seller_profile_id, code)
);

CREATE INDEX IF NOT EXISTS idx_barcodes_product ON product_barcodes (product_listing_id);
