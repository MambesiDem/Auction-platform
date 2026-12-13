CREATE TABLE IF NOT EXISTS seller_payout_details (
    id uuid PRIMARY KEY,
    seller_profile_id uuid NOT NULL UNIQUE REFERENCES seller_profiles(id),
    bank_name varchar(80) NOT NULL,
    account_holder varchar(120) NOT NULL,
    account_type varchar(20) NOT NULL,
    account_number varchar(20) NOT NULL,
    branch_code varchar(10) NOT NULL,
    updated_by varchar(255),
    updated_at timestamp NOT NULL
);
