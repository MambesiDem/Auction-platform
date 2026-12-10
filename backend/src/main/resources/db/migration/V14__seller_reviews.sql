-- A buyer's rating of a store, tied to one delivered order. One review per order.
CREATE TABLE seller_reviews (
                                id                uuid PRIMARY KEY,
                                seller_profile_id uuid        NOT NULL REFERENCES seller_profiles (id),
                                order_id          uuid        NOT NULL UNIQUE REFERENCES orders (id),
                                buyer_id          uuid        NOT NULL REFERENCES users (id),
                                rating            integer     NOT NULL,
                                comment           varchar(1000),
                                created_at        timestamp   NOT NULL,
                                CONSTRAINT chk_seller_review_rating CHECK (rating BETWEEN 1 AND 5)
);

CREATE INDEX idx_seller_reviews_profile ON seller_reviews (seller_profile_id, created_at DESC);