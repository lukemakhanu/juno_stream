CREATE TABLE IF NOT EXISTS ratings (
    id          UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    show_id     TEXT         NOT NULL,
    user_id     UUID         NOT NULL,
    stars       SMALLINT     NOT NULL CHECK (stars BETWEEN 1 AND 5),
    review      TEXT         NOT NULL DEFAULT '',
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    updated_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
    UNIQUE (show_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_ratings_show_id ON ratings(show_id);
