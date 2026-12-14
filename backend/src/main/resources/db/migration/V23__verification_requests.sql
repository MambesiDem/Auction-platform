CREATE TABLE IF NOT EXISTS verification_requests (
    id uuid PRIMARY KEY,
    seller_profile_id uuid NOT NULL REFERENCES seller_profiles(id),
    kind varchar(20) NOT NULL,
    status varchar(20) NOT NULL,
    legal_name varchar(150) NOT NULL,
    registration_number varchar(40),
    contact_phone varchar(30) NOT NULL,
    requested_by varchar(255),
    review_note varchar(500),
    reviewed_by varchar(255),
    reviewed_at timestamp,
    created_at timestamp NOT NULL
);
