-- Latest driver position per active delivery (live tracking). One row per delivery, never a trail.
CREATE TABLE IF NOT EXISTS driver_locations (
    delivery_id uuid PRIMARY KEY,
    latitude    double precision NOT NULL,
    longitude   double precision NOT NULL,
    accuracy    double precision,
    updated_at  timestamp NOT NULL
);
