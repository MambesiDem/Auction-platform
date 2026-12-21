CREATE TABLE stock_receipts (
    id                 uuid PRIMARY KEY,
    seller_id          uuid         NOT NULL REFERENCES users (id),
    seller_profile_id  uuid,
    branch_id          uuid,
    receipt_seq        integer      NOT NULL,
    receipt_number     varchar(30)  NOT NULL,
    source             varchar(20)  NOT NULL,
    supplier_name      varchar(150),
    reference          varchar(100),
    note               varchar(500),
    status             varchar(20)  NOT NULL,
    request_key        varchar(64)  NOT NULL,
    received_by_id     uuid         NOT NULL,
    received_by        varchar(255) NOT NULL,
    created_at         timestamp    NOT NULL,
    reversed_at        timestamp,
    reverse_reason     varchar(500),
    reversed_by        varchar(255),
    CONSTRAINT uq_receipt_number UNIQUE (seller_id, receipt_seq),
    CONSTRAINT uq_receipt_request UNIQUE (request_key)
);

CREATE INDEX idx_stock_receipts_seller ON stock_receipts (seller_id, created_at DESC);

CREATE TABLE stock_receipt_lines (
    id                  uuid PRIMARY KEY,
    receipt_id          uuid         NOT NULL REFERENCES stock_receipts (id),
    product_listing_id  uuid         NOT NULL,
    title               varchar(200) NOT NULL,
    quantity            integer      NOT NULL CHECK (quantity > 0),
    unit_cost           numeric(19,2)
);

CREATE INDEX idx_stock_receipt_lines_receipt ON stock_receipt_lines (receipt_id);

ALTER TABLE stock_movements ADD COLUMN IF NOT EXISTS receipt_id uuid;
