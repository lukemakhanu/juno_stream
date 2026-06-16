package postgres

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type RatingRepository struct {
	pool *pgxpool.Pool
}

func NewRatingRepository(pool *pgxpool.Pool) *RatingRepository {
	return &RatingRepository{pool: pool}
}

type ReviewRow struct {
	UserID      string
	DisplayName string
	Stars       int
	Review      string
	UpdatedAt   time.Time
}

func (r *RatingRepository) UpsertRating(ctx context.Context, showID, userID, displayName string, stars int, review string) error {
	_, err := r.pool.Exec(ctx, `
		INSERT INTO ratings (show_id, user_id, display_name, stars, review, updated_at)
		VALUES ($1, $2, $3, $4, $5, NOW())
		ON CONFLICT (show_id, user_id) DO UPDATE
		  SET display_name = EXCLUDED.display_name,
		      stars        = EXCLUDED.stars,
		      review       = EXCLUDED.review,
		      updated_at   = NOW()
	`, showID, userID, displayName, stars, review)
	return err
}

func (r *RatingRepository) ListReviews(ctx context.Context, showID string, limit int) ([]ReviewRow, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT user_id, display_name, stars, review, updated_at
		FROM ratings
		WHERE show_id = $1 AND review != '' AND display_name != ''
		ORDER BY updated_at DESC
		LIMIT $2
	`, showID, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var result []ReviewRow
	for rows.Next() {
		var row ReviewRow
		if err := rows.Scan(&row.UserID, &row.DisplayName, &row.Stars, &row.Review, &row.UpdatedAt); err != nil {
			return nil, err
		}
		result = append(result, row)
	}
	return result, rows.Err()
}

func (r *RatingRepository) GetSummary(ctx context.Context, showID string) (float64, int, error) {
	var avg float64
	var count int
	err := r.pool.QueryRow(ctx, `
		SELECT COALESCE(AVG(stars)::float8, 0), COUNT(*)
		FROM ratings WHERE show_id = $1
	`, showID).Scan(&avg, &count)
	return avg, count, err
}

func (r *RatingRepository) GetUserRating(ctx context.Context, showID, userID string) (int, string, bool, error) {
	var stars int
	var review string
	err := r.pool.QueryRow(ctx, `
		SELECT stars, review FROM ratings WHERE show_id = $1 AND user_id = $2
	`, showID, userID).Scan(&stars, &review)
	if errors.Is(err, pgx.ErrNoRows) {
		return 0, "", false, nil
	}
	return stars, review, err == nil, err
}
