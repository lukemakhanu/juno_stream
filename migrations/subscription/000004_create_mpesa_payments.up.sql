CREATE TABLE IF NOT EXISTS mpesa_payments (
    id                   TEXT        NOT NULL PRIMARY KEY,
    account_id           TEXT        NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    plan_id              TEXT        NOT NULL REFERENCES plans(id),
    phone_number         TEXT        NOT NULL,
    amount_kes           BIGINT      NOT NULL,
    merchant_request_id  TEXT        NOT NULL DEFAULT '',
    checkout_request_id  TEXT        NOT NULL UNIQUE,   -- Daraja's idempotency key
    mpesa_receipt        TEXT        NOT NULL DEFAULT '',
    result_code          TEXT        NOT NULL DEFAULT '',
    result_desc          TEXT        NOT NULL DEFAULT '',
    status               TEXT        NOT NULL DEFAULT 'pending'
                                     CHECK (status IN ('pending','completed','failed','cancelled')),
    created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_mpesa_account           ON mpesa_payments (account_id);
CREATE INDEX IF NOT EXISTS idx_mpesa_checkout_req_id   ON mpesa_payments (checkout_request_id);
CREATE INDEX IF NOT EXISTS idx_mpesa_status            ON mpesa_payments (status);
