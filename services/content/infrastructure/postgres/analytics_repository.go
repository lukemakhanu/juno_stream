package postgres

import (
	"context"

	"github.com/jackc/pgx/v5/pgxpool"
)

type AnalyticsStats struct {
	PublishedShows int
	ReadyEpisodes  int
	UniqueViewers  int
	TotalViews     int
	TopShows       []TopShow
}

type TopShow struct {
	ShowID           string
	Title            string
	PosterURL        string
	ViewCount        int
	AvgCompletionPct float64
}

type AnalyticsRepository struct{ pool *pgxpool.Pool }

func NewAnalyticsRepository(pool *pgxpool.Pool) *AnalyticsRepository {
	return &AnalyticsRepository{pool: pool}
}

// TrendingShow is a lightweight view used in the trending row.
type TrendingShow struct {
	ShowID    string
	Title     string
	PosterURL string
	BannerURL string
	Tagline   string
	ViewCount int
}

// GetTrending returns the most-watched published shows over the last `days` days.
func (r *AnalyticsRepository) GetTrending(ctx context.Context, days, limit int) ([]TrendingShow, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT s.id, s.title, s.poster_url, s.banner_url, s.tagline,
		       COUNT(*) AS view_count
		FROM shows s
		JOIN episodes e ON e.show_id = s.id
		JOIN watch_progress wp ON wp.episode_id = e.id
		WHERE s.status = 'published'
		  AND wp.updated_at >= NOW() - make_interval(days => $1)
		GROUP BY s.id, s.title, s.poster_url, s.banner_url, s.tagline
		ORDER BY view_count DESC
		LIMIT $2
	`, days, limit)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var result []TrendingShow
	for rows.Next() {
		var t TrendingShow
		if err := rows.Scan(&t.ShowID, &t.Title, &t.PosterURL, &t.BannerURL, &t.Tagline, &t.ViewCount); err != nil {
			return nil, err
		}
		result = append(result, t)
	}
	return result, rows.Err()
}

func (r *AnalyticsRepository) GetStats(ctx context.Context) (*AnalyticsStats, error) {
	var s AnalyticsStats

	// Four scalar counters in one round-trip
	err := r.pool.QueryRow(ctx, `
		SELECT
		  (SELECT COUNT(*)              FROM shows         WHERE status='published')  AS published_shows,
		  (SELECT COUNT(*)              FROM episodes      WHERE status='ready')       AS ready_episodes,
		  (SELECT COUNT(DISTINCT user_id) FROM watch_progress)                        AS unique_viewers,
		  (SELECT COUNT(*)              FROM watch_progress)                           AS total_views
	`).Scan(&s.PublishedShows, &s.ReadyEpisodes, &s.UniqueViewers, &s.TotalViews)
	if err != nil {
		return nil, err
	}

	// Top 8 shows by watch-event count
	rows, err := r.pool.Query(ctx, `
		SELECT
		  s.id,
		  s.title,
		  s.poster_url,
		  COUNT(wp.user_id)                                                             AS view_count,
		  COALESCE(
		    AVG(CASE WHEN wp.duration_secs > 0
		             THEN wp.position_secs::float / wp.duration_secs * 100
		             ELSE NULL END), 0)                                                 AS avg_completion_pct
		FROM shows s
		LEFT JOIN episodes  e  ON e.show_id   = s.id
		LEFT JOIN watch_progress wp ON wp.episode_id = e.id
		WHERE s.status = 'published'
		GROUP BY s.id, s.title, s.poster_url
		ORDER BY view_count DESC
		LIMIT 8
	`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	for rows.Next() {
		var t TopShow
		if err := rows.Scan(&t.ShowID, &t.Title, &t.PosterURL, &t.ViewCount, &t.AvgCompletionPct); err != nil {
			return nil, err
		}
		s.TopShows = append(s.TopShows, t)
	}
	return &s, rows.Err()
}
