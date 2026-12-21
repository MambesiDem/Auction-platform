-- An order can hold several items from one store (a cart checkout). Older orders have no lines
-- and keep working from their own listing, quantity and price.
CREATE TABLE IF NOT EXISTS order_lines (
    id                 uuid PRIMARY KEY,
    order_id           uuid NOT NULL REFERENCES orders(id),
    product_listing_id uuid NOT NULL REFERENCES product_listings(id),
    position           integer NOT NULL DEFAULT 0,
    title              varchar(255) NOT NULL,
    unit_price         numeric(19,2) NOT NULL,
    quantity           integer NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_order_lines_order ON order_lines(order_id);
CREATE INDEX IF NOT EXISTS idx_order_lines_listing ON order_lines(product_listing_id);
