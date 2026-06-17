CREATE TABLE IF NOT EXISTS platform_settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL DEFAULT '',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

INSERT INTO platform_settings (key, value) VALUES
  ('mpesa_enabled',        'true'),
  ('stripe_enabled',       'false'),
  ('allow_signups',        'true'),
  ('maintenance_mode',     'false'),
  ('comments_enabled',     'true'),
  ('watch_party_enabled',  'true'),
  ('platform_tagline',     ''),
  ('terms_and_conditions', '')
ON CONFLICT (key) DO NOTHING;
