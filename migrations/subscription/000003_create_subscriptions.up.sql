CREATE TABLE IF NOT EXISTS subscriptions (
    id                      TEXT        NOT NULL PRIMARY KEY,
    account_id              TEXT        NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
    plan_id                 TEXT        NOT NULL REFERENCES plans(id),
    stripe_subscription_id  TEXT        NOT NULL DEFAULT '',
    stripe_customer_id      TEXT        NOT NULL DEFAULT '',
    payment_provider        TEXT        NOT NULL DEFAULT 'stripe'
                                        CHECK (payment_provider IN ('stripe', 'mpesa')),
    status                  TEXT        NOT NULL
                                        CHECK (status IN ('trialing','active','past_due','cancelled','expired')),
    current_period_start    TIMESTAMPTZ NOT NULL,
    current_period_end      TIMESTAMPTZ NOT NULL,
    cancel_at_period_end    BOOLEAN     NOT NULL DEFAULT FALSE,
    created_at              TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_subscriptions_account       ON subscriptions (account_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_stripe_sub_id ON subscriptions (stripe_subscription_id) WHERE stripe_subscription_id <> '';
CREATE INDEX IF NOT EXISTS idx_subscriptions_status        ON subscriptions (status);
