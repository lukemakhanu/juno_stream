ALTER TABLE ratings ADD COLUMN IF NOT EXISTS display_name TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS idx_ratings_show_id_updated ON ratings(show_id, updated_at DESC);
