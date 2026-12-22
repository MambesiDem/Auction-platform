-- Real-email sign-up.
-- Every account that exists today counts as confirmed, so nobody is locked out when
-- verification is switched on. New accounts are marked by the application.
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified boolean NOT NULL DEFAULT true;

-- One-time codes sent by email (confirm an address, reset a password). Only a hash is stored.
CREATE TABLE IF NOT EXISTS email_otps (
    id              uuid PRIMARY KEY,
    email           varchar(255) NOT NULL,
    purpose         varchar(30)  NOT NULL,
    code_hash       varchar(100) NOT NULL,
    expires_at      timestamp    NOT NULL,
    attempts        integer      NOT NULL DEFAULT 0,
    last_sent_at    timestamp    NOT NULL,
    window_start    timestamp    NOT NULL,
    sends_in_window integer      NOT NULL DEFAULT 0,
    CONSTRAINT uq_email_otps_email_purpose UNIQUE (email, purpose)
);
