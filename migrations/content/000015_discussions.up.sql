CREATE TABLE IF NOT EXISTS episode_comments (
    id          TEXT PRIMARY KEY,
    episode_id  TEXT NOT NULL,
    user_id     TEXT NOT NULL,
    display_name TEXT NOT NULL DEFAULT 'Anonymous',
    body        TEXT NOT NULL,
    spoiler     BOOLEAN NOT NULL DEFAULT FALSE,
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_episode_comments_episode ON episode_comments(episode_id, created_at DESC);
