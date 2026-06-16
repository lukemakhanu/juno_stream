CREATE TABLE IF NOT EXISTS plans (
    id               TEXT        NOT NULL PRIMARY KEY,
    name             TEXT        NOT NULL,
    description      TEXT        NOT NULL DEFAULT '',
    price_kes        BIGINT      NOT NULL,           -- price in Kenyan Shillings
    stripe_price_id  TEXT        NOT NULL DEFAULT '',-- empty until Stripe is configured
    billing_interval TEXT        NOT NULL
                                 CHECK (billing_interval IN ('monthly','quarterly','half_yearly','yearly')),
    interval_months  INT         NOT NULL,
    max_seats        INT         NOT NULL DEFAULT 4,
    is_active        BOOLEAN     NOT NULL DEFAULT TRUE,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ── Seed plans ────────────────────────────────────────────────────────────────
-- Update stripe_price_id values after creating prices in your Stripe dashboard.

INSERT INTO plans (id, name, description, price_kes, stripe_price_id, billing_interval, interval_months, max_seats)
VALUES
    ('plan_monthly',     'Monthly',    'Full access — billed monthly',              500,  '', 'monthly',     1,  4),
    ('plan_quarterly',   'Quarterly',  'Full access — billed every 3 months',       1300, '', 'quarterly',   3,  4),
    ('plan_half_yearly', 'Half-Year',  'Full access — billed every 6 months',       2000, '', 'half_yearly', 6,  4),
    ('plan_yearly',      'Annual',     'Full access — billed yearly (best value)',  3500, '', 'yearly',      12, 4)
ON CONFLICT (id) DO NOTHING;
