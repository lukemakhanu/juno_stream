ALTER TABLE episode_comments
  ADD COLUMN IF NOT EXISTS flagged           BOOL NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS flag_reason       TEXT NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS moderation_status TEXT NOT NULL DEFAULT 'ok';

CREATE INDEX IF NOT EXISTS idx_episode_comments_flagged ON episode_comments (flagged) WHERE flagged = true;
