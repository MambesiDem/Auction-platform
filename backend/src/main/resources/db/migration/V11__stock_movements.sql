CREATE TABLE stock_movements (
                                 id                 uuid PRIMARY KEY,
                                 product_listing_id uuid         NOT NULL REFERENCES product_listings (id),
                                 branch_id          uuid,
                                 delta              integer      NOT NULL CHECK (delta <> 0),
                                 quantity_after     integer      NOT NULL CHECK (quantity_after >= 0),
                                 reason             varchar(30)  NOT NULL,
                                 note               varchar(500),
                                 actor_email        varchar(255) NOT NULL,
                                 order_id           uuid REFERENCES orders (id),
                                 created_at         timestamp    NOT NULL
);

CREATE INDEX idx_stock_movements_listing ON stock_movements (product_listing_id, created_at DESC);