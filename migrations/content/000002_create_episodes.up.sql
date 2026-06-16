CREATE TABLE IF NOT EXISTS episodes (
    id             TEXT PRIMARY KEY,
    show_id        TEXT NOT NULL REFERENCES shows(id) ON DELETE CASCADE,
    title          TEXT NOT NULL,
    description    TEXT NOT NULL DEFAULT '',
    season_number  INT  NOT NULL DEFAULT 1,
    episode_number INT  NOT NULL DEFAULT 1,
    duration_mins  INT  NOT NULL DEFAULT 0,
    video_key      TEXT NOT NULL DEFAULT '',  -- storage key, not a public URL
    thumbnail_url  TEXT NOT NULL DEFAULT '',
    status         TEXT NOT NULL DEFAULT 'draft'
                       CHECK (status IN ('draft','processing','ready','archived')),
    published_at   TIMESTAMPTZ,
    created_at     TIMESTAMPTZ NOT NULL,
    updated_at     TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_episodes_show_id ON episodes(show_id);
CREATE INDEX IF NOT EXISTS idx_episodes_status  ON episodes(status);
