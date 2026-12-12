CREATE TABLE in_person_sales (
    id                 uuid PRIMARY KEY,
    seller_id          uuid          NOT NULL REFERENCES users (id),
    seller_profile_id  uuid,
    branch_id          uuid,
    receipt_seq        integer       NOT NULL,
    receipt_number     varchar(30)   NOT NULL,
    payment_method     varchar(20)   NOT NULL,
    total              numeric(19,2) NOT NULL,
    status             varchar(20)   NOT NULL,
    customer_name      varchar(120),
    customer_phone     varchar(30),
    request_key        varchar(64)   NOT NULL,
    recorded_by_id     uuid          NOT NULL,
    recorded_by        varchar(255)  NOT NULL,
    created_at         timestamp     NOT NULL,
    voided_at          timestamp,
    void_reason        varchar(500),
    voided_by          varchar(255),
    CONSTRAINT uq_sale_receipt UNIQUE (seller_id, receipt_seq),
    CONSTRAINT uq_sale_request UNIQUE (request_key)
);

CREATE INDEX idx_in_person_sales_seller ON in_person_sales (seller_id, created_at DESC);
CREATE INDEX idx_in_person_sales_profile ON in_person_sales (seller_profile_id, created_at DESC);

CREATE TABLE in_person_sale_lines (
    id                  uuid PRIMARY KEY,
    sale_id             uuid          NOT NULL REFERENCES in_person_sales (id),
    product_listing_id  uuid          NOT NULL,
    title               varchar(200)  NOT NULL,
    unit_price          numeric(19,2) NOT NULL,
    quantity            integer       NOT NULL CHECK (quantity > 0),
    line_total          numeric(19,2) NOT NULL
);

CREATE INDEX idx_in_person_sale_lines_sale ON in_person_sale_lines (sale_id);

ALTER TABLE stock_movements ADD COLUMN IF NOT EXISTS sale_id uuid;
