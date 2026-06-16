CREATE TABLE IF NOT EXISTS watch_progress (
    user_id     TEXT        NOT NULL,
    episode_id  TEXT        NOT NULL REFERENCES episodes(id) ON DELETE CASCADE,
    position_secs INT       NOT NULL DEFAULT 0,
    duration_secs INT       NOT NULL DEFAULT 0,
    completed   BOOLEAN     NOT NULL DEFAULT FALSE,
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, episode_id)
);

CREATE INDEX IF NOT EXISTS idx_watch_progress_user ON watch_progress(user_id, updated_at DESC);
