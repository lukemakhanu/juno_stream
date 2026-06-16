ALTER TABLE watch_progress DROP COLUMN IF EXISTS profile_id;
ALTER TABLE watchlist      DROP COLUMN IF EXISTS profile_id;
DROP TABLE IF EXISTS profiles;
