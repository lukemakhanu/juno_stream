package postgres

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

type WatchProgressRow struct {
	EpisodeID    string
	ShowID       string
	ShowTitle    string
	EpisodeTitle string
	SeasonNumber int
	EpisodeNum   int
	ThumbnailURL string
	PositionSecs int
	DurationSecs int
	Completed    bool
	UpdatedAt    time.Time
}

type WatchProgressRepository struct {
	db *pgxpool.Pool
}

func NewWatchProgressRepository(db *pgxpool.Pool) *WatchProgressRepository {
	return &WatchProgressRepository{db: db}
}

func (r *WatchProgressRepository) Upsert(ctx context.Context, userID, episodeID string, positionSecs, durationSecs int, completed bool) error {
	_, err := r.db.Exec(ctx, `
		INSERT INTO watch_progress (user_id, episode_id, position_secs, duration_secs, completed, updated_at)
		VALUES ($1, $2, $3, $4, $5, NOW())
		ON CONFLICT (user_id, episode_id)
		DO UPDATE SET position_secs = $3, duration_secs = $4, completed = $5, updated_at = NOW()
	`, userID, episodeID, positionSecs, durationSecs, completed)
	return err
}

func (r *WatchProgressRepository) ListAllForUser(ctx context.Context, userID string, limit int) ([]WatchProgressRow, error) {
	rows, err := r.db.Query(ctx, `
		SELECT
			wp.episode_id, e.show_id, s.title, e.title,
			e.season_number, e.episode_number, e.thumbnail_url,
			wp.position_secs, wp.duration_secs, wp.completed, wp.updated_at
		FROM watch_progress wp
		JOIN episodes e ON e.id = wp.episode_id
		JOIN shows s ON s.id = e.show_id
		WHERE wp.user_id = $1
		ORDER BY wp.updated_at DESC
		LIMIT $2
	`, userID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var results []WatchProgressRow
	for rows.Next() {
		var row WatchProgressRow
		if err := rows.Scan(
			&row.EpisodeID, &row.ShowID, &row.ShowTitle, &row.EpisodeTitle,
			&row.SeasonNumber, &row.EpisodeNum, &row.ThumbnailURL,
			&row.PositionSecs, &row.DurationSecs, &row.Completed, &row.UpdatedAt,
		); err != nil {
			return nil, err
		}
		results = append(results, row)
	}
	return results, rows.Err()
}

func (r *WatchProgressRepository) ListForUser(ctx context.Context, userID string, limit int) ([]WatchProgressRow, error) {
	rows, err := r.db.Query(ctx, `
		SELECT
			wp.episode_id, e.show_id, s.title, e.title,
			e.season_number, e.episode_number, e.thumbnail_url,
			wp.position_secs, wp.duration_secs, wp.completed, wp.updated_at
		FROM watch_progress wp
		JOIN episodes e ON e.id = wp.episode_id
		JOIN shows s ON s.id = e.show_id
		WHERE wp.user_id = $1 AND wp.completed = FALSE
		ORDER BY wp.updated_at DESC
		LIMIT $2
	`, userID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var results []WatchProgressRow
	for rows.Next() {
		var row WatchProgressRow
		if err := rows.Scan(
			&row.EpisodeID, &row.ShowID, &row.ShowTitle, &row.EpisodeTitle,
			&row.SeasonNumber, &row.EpisodeNum, &row.ThumbnailURL,
			&row.PositionSecs, &row.DurationSecs, &row.Completed, &row.UpdatedAt,
		); err != nil {
			return nil, err
		}
		results = append(results, row)
	}
	return results, rows.Err()
}
