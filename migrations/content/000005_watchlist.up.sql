CREATE TABLE IF NOT EXISTS watchlist (
    user_id  TEXT NOT NULL,
    show_id  TEXT NOT NULL REFERENCES shows(id) ON DELETE CASCADE,
    added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, show_id)
);

-- Covering index for fast per-user list ordered by recency
CREATE INDEX IF NOT EXISTS idx_watchlist_user ON watchlist(user_id, added_at DESC);
