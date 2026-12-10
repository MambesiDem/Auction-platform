-- Runs before every Flyway migrate. Safe to repeat: every step is "if missing".
--
-- Why this exists: migrations V4 onward were written on a database where Hibernate
-- (ddl-auto=update) had already created the Buy Now table `product_listings` and
-- the columns `orders.seller_id` / `orders.product_listing_id`. A database that never
-- ran Buy Now code (production, before the first merge to main) lacks them, because
-- Hibernate only creates them AFTER Flyway finishes. Without this file V4 fails with
-- 'relation "product_listings" does not exist'.
--
-- Hibernate adds anything else that is missing once the app has started.
DO $$
BEGIN
    IF to_regclass('public.users') IS NOT NULL
       AND to_regclass('public.orders') IS NOT NULL THEN

        CREATE TABLE IF NOT EXISTS product_listings (
            id             uuid PRIMARY KEY,
            version        bigint,
            seller_id      uuid          NOT NULL REFERENCES users (id),
            title          varchar(200)  NOT NULL,
            description    varchar(10000) NOT NULL,
            category       varchar(100)  NOT NULL,
            item_condition varchar(30)   NOT NULL,
            unit_price     numeric(19,2) NOT NULL,
            stock_quantity integer       NOT NULL,
            image_url      varchar(2000),
            status         varchar(30)   NOT NULL,
            created_at     timestamp     NOT NULL
        );

        ALTER TABLE orders ADD COLUMN IF NOT EXISTS seller_id uuid REFERENCES users (id);
        ALTER TABLE orders ADD COLUMN IF NOT EXISTS product_listing_id uuid REFERENCES product_listings (id);

        -- Auction orders created before orders carried a seller: take it from the auction.
        IF to_regclass('public.auction_items') IS NOT NULL THEN
            UPDATE orders o
               SET seller_id = a.owner_id
              FROM auction_items a
             WHERE o.seller_id IS NULL
               AND o.auction_id = a.id;
        END IF;
    END IF;
END
$$;
