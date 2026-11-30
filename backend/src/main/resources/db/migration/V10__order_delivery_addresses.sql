ALTER TABLE orders
    ADD COLUMN dropoff_address_id uuid REFERENCES addresses(id),
    ADD COLUMN dropoff_recipient_name varchar(120),
    ADD COLUMN dropoff_phone varchar(20),
    ADD COLUMN pickup_location_id uuid REFERENCES store_locations(id);

ALTER TABLE deliveries
    ADD COLUMN pickup_address_id uuid REFERENCES addresses(id),
    ADD COLUMN dropoff_address_id uuid REFERENCES addresses(id),
    ADD COLUMN pickup_location_name varchar(120),
    ADD COLUMN pickup_phone varchar(20),
    ADD COLUMN dropoff_recipient_name varchar(120),
    ADD COLUMN dropoff_phone varchar(20);