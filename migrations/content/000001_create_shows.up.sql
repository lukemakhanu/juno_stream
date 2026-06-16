CREATE TABLE IF NOT EXISTS shows (
    id          TEXT PRIMARY KEY,
    title       TEXT NOT NULL,
    tagline     TEXT NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    genres      TEXT NOT NULL DEFAULT '',   -- comma-separated
    year        INT  NOT NULL DEFAULT 0,
    age_rating  TEXT NOT NULL DEFAULT '',
    director    TEXT NOT NULL DEFAULT '',
    "cast"      TEXT NOT NULL DEFAULT '',   -- comma-separated
    poster_url  TEXT NOT NULL DEFAULT '',
    banner_url  TEXT NOT NULL DEFAULT '',
    trailer_url TEXT NOT NULL DEFAULT '',
    featured    BOOLEAN NOT NULL DEFAULT FALSE,
    status      TEXT NOT NULL DEFAULT 'draft'
                    CHECK (status IN ('draft','published','archived')),
    created_at  TIMESTAMPTZ NOT NULL,
    updated_at  TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_shows_status    ON shows(status);
CREATE INDEX IF NOT EXISTS idx_shows_featured  ON shows(featured) WHERE status = 'published';
