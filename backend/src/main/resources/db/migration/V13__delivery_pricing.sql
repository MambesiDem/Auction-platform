-- The delivery price is fixed on the order when the buyer starts paying.
ALTER TABLE orders
    ADD COLUMN delivery_fee              numeric(19,2),
    ADD COLUMN delivery_driver_amount    numeric(19,2),
    ADD COLUMN delivery_platform_amount  numeric(19,2),
    ADD COLUMN delivery_distance_km      numeric(6,1),
    ADD COLUMN delivery_distance_source  varchar(12),
    ADD COLUMN delivery_quoted_at        timestamp;

-- Part of the buyer's payment that is delivery. Item money stays in the other columns.
ALTER TABLE payments
    ADD COLUMN delivery_amount numeric(19,2) NOT NULL DEFAULT 0;

-- One row per completed delivery: what the driver earned and what the platform kept.
CREATE TABLE driver_earnings (
                                 id               uuid PRIMARY KEY,
                                 delivery_id      uuid          NOT NULL UNIQUE REFERENCES deliveries (id),
                                 driver_id        uuid          NOT NULL REFERENCES users (id),
                                 order_id         uuid          REFERENCES orders (id),
                                 delivery_price   numeric(19,2) NOT NULL,
                                 driver_amount    numeric(19,2) NOT NULL,
                                 platform_amount  numeric(19,2) NOT NULL,
                                 distance_km      numeric(6,1),
                                 status           varchar(20)   NOT NULL,
                                 payout_reference varchar(300),
                                 created_at       timestamp     NOT NULL,
                                 paid_at          timestamp,
                                 CONSTRAINT chk_driver_earning_split CHECK (driver_amount + platform_amount = delivery_price)
);

CREATE INDEX idx_driver_earnings_driver ON driver_earnings (driver_id, created_at DESC);