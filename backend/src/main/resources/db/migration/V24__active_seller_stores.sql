CREATE TABLE IF NOT EXISTS active_seller_stores (
    user_id uuid PRIMARY KEY,
    seller_profile_id uuid NOT NULL,
    updated_at timestamp NOT NULL
);
