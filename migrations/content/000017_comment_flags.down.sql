ALTER TABLE episode_comments
  DROP COLUMN IF EXISTS flagged,
  DROP COLUMN IF EXISTS flag_reason,
  DROP COLUMN IF EXISTS moderation_status;
