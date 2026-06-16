DROP TRIGGER IF EXISTS trgr_shows_search ON shows;
DROP FUNCTION IF EXISTS shows_search_vector_update();
DROP INDEX IF EXISTS idx_shows_search;
ALTER TABLE shows DROP COLUMN IF EXISTS search_vector;
