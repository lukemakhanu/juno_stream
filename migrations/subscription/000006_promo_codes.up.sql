CREATE TABLE promo_codes (
  id           TEXT PRIMARY KEY,
  code         TEXT NOT NULL UNIQUE,
  description  TEXT NOT NULL DEFAULT '',
  discount_pct INT  NOT NULL CHECK (discount_pct BETWEEN 1 AND 100),
  max_uses     INT  NOT NULL DEFAULT 0,   -- 0 = unlimited
  uses         INT  NOT NULL DEFAULT 0,
  expires_at   TIMESTAMPTZ,
  is_active    BOOL NOT NULL DEFAULT true,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_promo_codes_code ON promo_codes (code) WHERE is_active = true;
