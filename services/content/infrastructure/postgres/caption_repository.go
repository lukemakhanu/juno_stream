package postgres

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type Caption struct {
	ID        string
	EpisodeID string
	Language  string
	Label     string
	VttURL    string
	CreatedAt time.Time
}

type CaptionRepository struct{ pool *pgxpool.Pool }

func NewCaptionRepository(pool *pgxpool.Pool) *CaptionRepository {
	return &CaptionRepository{pool: pool}
}

func (r *CaptionRepository) Save(ctx context.Context, c Caption) error {
	_, err := r.pool.Exec(ctx,
		`INSERT INTO captions (id, episode_id, language, label, vtt_url, created_at)
		 VALUES ($1,$2,$3,$4,$5,$6)
		 ON CONFLICT (id) DO UPDATE SET language=$3, label=$4, vtt_url=$5`,
		c.ID, c.EpisodeID, c.Language, c.Label, c.VttURL, c.CreatedAt,
	)
	return err
}

func (r *CaptionRepository) FindByEpisodeID(ctx context.Context, episodeID string) ([]Caption, error) {
	rows, err := r.pool.Query(ctx,
		`SELECT id, episode_id, language, label, vtt_url, created_at
		 FROM captions WHERE episode_id=$1 ORDER BY language`,
		episodeID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var result []Caption
	for rows.Next() {
		var c Caption
		if err := rows.Scan(&c.ID, &c.EpisodeID, &c.Language, &c.Label, &c.VttURL, &c.CreatedAt); err != nil {
			return nil, err
		}
		result = append(result, c)
	}
	return result, rows.Err()
}

func (r *CaptionRepository) Delete(ctx context.Context, captionID string) error {
	res, err := r.pool.Exec(ctx, `DELETE FROM captions WHERE id=$1`, captionID)
	if err != nil {
		return err
	}
	if res.RowsAffected() == 0 {
		return errors.New("caption not found")
	}
	return nil
}

// DeleteByEpisode removes all captions for an episode (used when episode is deleted).
func (r *CaptionRepository) DeleteByEpisode(ctx context.Context, episodeID string) error {
	_, err := r.pool.Exec(ctx, `DELETE FROM captions WHERE episode_id=$1`, episodeID)
	return err
}

// FindByID returns the owning episode_id for authorization checks.
func (r *CaptionRepository) FindByID(ctx context.Context, captionID string) (Caption, error) {
	var c Caption
	err := r.pool.QueryRow(ctx,
		`SELECT id, episode_id, language, label, vtt_url, created_at FROM captions WHERE id=$1`,
		captionID,
	).Scan(&c.ID, &c.EpisodeID, &c.Language, &c.Label, &c.VttURL, &c.CreatedAt)
	if errors.Is(err, pgx.ErrNoRows) {
		return c, errors.New("caption not found")
	}
	return c, err
}
