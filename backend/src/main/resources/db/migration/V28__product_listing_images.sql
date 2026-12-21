-- Several pictures per Buy Now product. The first one is also kept in product_listings.image_url.
CREATE TABLE IF NOT EXISTS product_listing_images (
    product_listing_id uuid          NOT NULL REFERENCES product_listings (id),
    position           integer       NOT NULL,
    url                varchar(2000) NOT NULL,
    PRIMARY KEY (product_listing_id, position)
);
