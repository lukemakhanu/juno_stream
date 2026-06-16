CREATE TABLE IF NOT EXISTS captions (
    id           TEXT PRIMARY KEY,
    episode_id   TEXT NOT NULL,
    language     TEXT NOT NULL DEFAULT 'en',
    label        TEXT NOT NULL DEFAULT 'English',
    vtt_url      TEXT NOT NULL,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_captions_episode_id ON captions(episode_id);
