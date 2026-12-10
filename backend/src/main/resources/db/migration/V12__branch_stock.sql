CREATE TABLE product_branch_stock (
                                      id                 uuid PRIMARY KEY,
                                      product_listing_id uuid    NOT NULL REFERENCES product_listings (id),
                                      branch_id          uuid    NOT NULL REFERENCES store_locations (id),
                                      quantity           integer NOT NULL CHECK (quantity >= 0),
                                      CONSTRAINT uq_product_branch UNIQUE (product_listing_id, branch_id)
);

CREATE INDEX idx_product_branch_stock_branch ON product_branch_stock (branch_id);

-- Existing stock goes to each seller's main branch (default, else oldest active).
INSERT INTO product_branch_stock (id, product_listing_id, branch_id, quantity)
SELECT gen_random_uuid(), p.id, main.id, p.stock_quantity
FROM product_listings p
         JOIN (
    SELECT DISTINCT ON (seller_profile_id) seller_profile_id, id
    FROM store_locations
    WHERE status = 'ACTIVE'
    ORDER BY seller_profile_id, is_default DESC, created_at ASC
) main ON main.seller_profile_id = p.seller_profile_id
WHERE p.stock_quantity > 0;

-- Earlier history lines belong to that same main branch.
UPDATE stock_movements m
SET branch_id = main.id
    FROM product_listings p
JOIN (
    SELECT DISTINCT ON (seller_profile_id) seller_profile_id, id
    FROM store_locations
    WHERE status = 'ACTIVE'
    ORDER BY seller_profile_id, is_default DESC, created_at ASC
) main ON main.seller_profile_id = p.seller_profile_id
WHERE m.product_listing_id = p.id
  AND m.branch_id IS NULL;