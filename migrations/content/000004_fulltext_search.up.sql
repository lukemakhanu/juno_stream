-- Add search_vector column for full-text search
ALTER TABLE shows ADD COLUMN IF NOT EXISTS search_vector tsvector;

-- GIN index makes tsvector lookups O(log n) instead of O(n)
CREATE INDEX IF NOT EXISTS idx_shows_search ON shows USING GIN(search_vector);

-- Trigger function keeps search_vector current on every INSERT/UPDATE.
-- Weights: A=title (highest), B=tagline, C=description, D=director/cast
CREATE OR REPLACE FUNCTION shows_search_vector_update() RETURNS trigger AS $$
BEGIN
    NEW.search_vector :=
        setweight(to_tsvector('english', coalesce(NEW.title,       '')), 'A') ||
        setweight(to_tsvector('english', coalesce(NEW.tagline,     '')), 'B') ||
        setweight(to_tsvector('english', coalesce(NEW.description, '')), 'C') ||
        setweight(to_tsvector('english', coalesce(NEW.director,    '')), 'D') ||
        setweight(to_tsvector('english', coalesce(NEW."cast",      '')), 'D');
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trgr_shows_search ON shows;
CREATE TRIGGER trgr_shows_search
    BEFORE INSERT OR UPDATE ON shows
    FOR EACH ROW EXECUTE FUNCTION shows_search_vector_update();

-- Backfill existing rows
UPDATE shows SET search_vector =
    setweight(to_tsvector('english', coalesce(title,       '')), 'A') ||
    setweight(to_tsvector('english', coalesce(tagline,     '')), 'B') ||
    setweight(to_tsvector('english', coalesce(description, '')), 'C') ||
    setweight(to_tsvector('english', coalesce(director,    '')), 'D') ||
    setweight(to_tsvector('english', coalesce("cast",      '')), 'D');
