-- Driver approval: a driver must send their details and be approved before taking jobs.
CREATE TABLE IF NOT EXISTS driver_profiles (
    id                  uuid PRIMARY KEY,
    user_id             uuid NOT NULL UNIQUE REFERENCES users (id),
    status              varchar(20) NOT NULL,
    vehicle_type        varchar(20),
    vehicle_description varchar(80),
    plate_number        varchar(15),
    service_area        varchar(100),
    contact_phone       varchar(20),
    review_note         varchar(500),
    reviewed_by         varchar(255),
    reviewed_at         timestamp,
    bank_name           varchar(80),
    account_holder      varchar(120),
    account_type        varchar(20),
    account_number      varchar(20),
    branch_code         varchar(10),
    created_at          timestamp NOT NULL,
    updated_at          timestamp NOT NULL
);

-- Drivers who already exist keep working: they are approved as they are, and can add their details later.
INSERT INTO driver_profiles (id, user_id, status, created_at, updated_at)
SELECT gen_random_uuid(), u.id, 'APPROVED', now(), now()
FROM users u
WHERE u.role = 'DRIVER'
  AND NOT EXISTS (SELECT 1 FROM driver_profiles d WHERE d.user_id = u.id);
