package postgres

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

// WatchlistItem carries the joined show data returned to the client.
type WatchlistItem struct {
	ShowID    string
	Title     string
	PosterURL string
	Genres    string
	Year      int
	AgeRating string
	AddedAt   time.Time
}

type WatchlistRepository struct{ pool *pgxpool.Pool }

func NewWatchlistRepository(pool *pgxpool.Pool) *WatchlistRepository {
	return &WatchlistRepository{pool: pool}
}

// Add inserts a show into the user's watchlist. Silently succeeds if already present.
func (r *WatchlistRepository) Add(ctx context.Context, userID, showID string) error {
	_, err := r.pool.Exec(ctx,
		`INSERT INTO watchlist (user_id, show_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
		userID, showID,
	)
	return err
}

// Remove deletes a show from the user's watchlist.
func (r *WatchlistRepository) Remove(ctx context.Context, userID, showID string) error {
	_, err := r.pool.Exec(ctx,
		`DELETE FROM watchlist WHERE user_id=$1 AND show_id=$2`,
		userID, showID,
	)
	return err
}

// IsInList returns true if the show is in the user's watchlist.
func (r *WatchlistRepository) IsInList(ctx context.Context, userID, showID string) (bool, error) {
	var exists bool
	err := r.pool.QueryRow(ctx,
		`SELECT EXISTS(SELECT 1 FROM watchlist WHERE user_id=$1 AND show_id=$2)`,
		userID, showID,
	).Scan(&exists)
	return exists, err
}

// ListForUser returns up to limit watchlist entries with show metadata, newest first.
func (r *WatchlistRepository) ListForUser(ctx context.Context, userID string, limit int) ([]WatchlistItem, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT w.show_id, s.title, s.poster_url, s.genres, s.year, s.age_rating, w.added_at
		FROM watchlist w
		JOIN shows s ON s.id = w.show_id
		WHERE w.user_id = $1
		ORDER BY w.added_at DESC
		LIMIT $2`,
		userID, limit,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var items []WatchlistItem
	for rows.Next() {
		var it WatchlistItem
		if err := rows.Scan(&it.ShowID, &it.Title, &it.PosterURL, &it.Genres, &it.Year, &it.AgeRating, &it.AddedAt); err != nil {
			return nil, err
		}
		items = append(items, it)
	}
	return items, rows.Err()
}
