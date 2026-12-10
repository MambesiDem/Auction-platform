-- A buyer following a store. One row per buyer and store.
CREATE TABLE seller_follows (
    id                uuid PRIMARY KEY,
    seller_profile_id uuid      NOT NULL REFERENCES seller_profiles (id),
    user_id           uuid      NOT NULL REFERENCES users (id),
    created_at        timestamp NOT NULL,
    CONSTRAINT uq_seller_follow UNIQUE (seller_profile_id, user_id)
);

CREATE INDEX idx_seller_follows_user ON seller_follows (user_id, created_at DESC);

-- A buyer's report about a store, reviewed by an administrator.
CREATE TABLE seller_reports (
    id                uuid PRIMARY KEY,
    seller_profile_id uuid         NOT NULL REFERENCES seller_profiles (id),
    reporter_id       uuid         NOT NULL REFERENCES users (id),
    reason            varchar(30)  NOT NULL,
    details           varchar(1000),
    status            varchar(20)  NOT NULL,
    admin_note        varchar(1000),
    resolved_by       varchar(255),
    created_at        timestamp    NOT NULL,
    resolved_at       timestamp
);

CREATE INDEX idx_seller_reports_status ON seller_reports (status, created_at DESC);
CREATE INDEX idx_seller_reports_reporter ON seller_reports (reporter_id, created_at DESC);
