CREATE TABLE IF NOT EXISTS profiles (
    id           TEXT PRIMARY KEY,
    user_id      TEXT NOT NULL,
    name         TEXT NOT NULL,
    avatar_color TEXT NOT NULL DEFAULT '#d4af37',
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_profiles_user_id ON profiles(user_id);

ALTER TABLE watchlist      ADD COLUMN IF NOT EXISTS profile_id TEXT NOT NULL DEFAULT 'default';
ALTER TABLE watch_progress ADD COLUMN IF NOT EXISTS profile_id TEXT NOT NULL DEFAULT 'default';
