package postgres

import (
	"context"
	"errors"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/lukemakhanu/juno_stream/services/content/domain/show"
)

// ShowRepository implements show.Repository using PostgreSQL.
type ShowRepository struct{ pool *pgxpool.Pool }

func NewShowRepository(pool *pgxpool.Pool) *ShowRepository { return &ShowRepository{pool: pool} }

const insertShow = `
INSERT INTO shows
  (id,show_type,title,tagline,description,genres,year,age_rating,director,"cast",
   poster_url,banner_url,trailer_url,featured,status,created_at,updated_at)
VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`

func (r *ShowRepository) Save(ctx context.Context, s *show.Show) error {
	_, err := r.pool.Exec(ctx, insertShow,
		s.ID().String(), string(s.Type()), s.Title(), s.Tagline(), s.Description(),
		strings.Join(s.Genres(), ","), s.Year(), s.AgeRating(), s.Director(),
		strings.Join(s.Cast(), ","),
		s.PosterURL(), s.BannerURL(), s.TrailerURL(),
		s.IsFeatured(), string(s.Status()),
		s.CreatedAt(), s.UpdatedAt(),
	)
	return err
}

const updateShow = `
UPDATE shows SET show_type=$1,title=$2,tagline=$3,description=$4,genres=$5,year=$6,age_rating=$7,
  director=$8,"cast"=$9,poster_url=$10,banner_url=$11,trailer_url=$12,
  featured=$13,status=$14,updated_at=$15
WHERE id=$16`

func (r *ShowRepository) Update(ctx context.Context, s *show.Show) error {
	_, err := r.pool.Exec(ctx, updateShow,
		string(s.Type()), s.Title(), s.Tagline(), s.Description(),
		strings.Join(s.Genres(), ","), s.Year(), s.AgeRating(), s.Director(),
		strings.Join(s.Cast(), ","),
		s.PosterURL(), s.BannerURL(), s.TrailerURL(),
		s.IsFeatured(), string(s.Status()), s.UpdatedAt(),
		s.ID().String(),
	)
	return err
}

const selectShowByID = `
SELECT id,show_type,title,tagline,description,genres,year,age_rating,director,"cast",
       poster_url,banner_url,trailer_url,featured,status,created_at,updated_at
FROM shows WHERE id=$1`

func (r *ShowRepository) FindByID(ctx context.Context, id show.ShowID) (*show.Show, error) {
	return scanShow(r.pool.QueryRow(ctx, selectShowByID, id.String()))
}

const selectAll = `
SELECT id,show_type,title,tagline,description,genres,year,age_rating,director,"cast",
       poster_url,banner_url,trailer_url,featured,status,created_at,updated_at
FROM shows ORDER BY created_at DESC LIMIT $1 OFFSET $2`

func (r *ShowRepository) FindAll(ctx context.Context, limit, offset int) ([]*show.Show, error) {
	return r.queryShows(ctx, selectAll, limit, offset)
}

const selectPublished = `
SELECT id,show_type,title,tagline,description,genres,year,age_rating,director,"cast",
       poster_url,banner_url,trailer_url,featured,status,created_at,updated_at
FROM shows WHERE status='published' ORDER BY created_at DESC LIMIT $1 OFFSET $2`

func (r *ShowRepository) FindPublished(ctx context.Context, limit, offset int) ([]*show.Show, error) {
	return r.queryShows(ctx, selectPublished, limit, offset)
}

const selectFeatured = `
SELECT id,show_type,title,tagline,description,genres,year,age_rating,director,"cast",
       poster_url,banner_url,trailer_url,featured,status,created_at,updated_at
FROM shows WHERE status='published' AND featured=true ORDER BY updated_at DESC`

func (r *ShowRepository) FindFeatured(ctx context.Context) ([]*show.Show, error) {
	return r.queryShows(ctx, selectFeatured)
}

const selectByGenre = `
SELECT id,show_type,title,tagline,description,genres,year,age_rating,director,"cast",
       poster_url,banner_url,trailer_url,featured,status,created_at,updated_at
FROM shows WHERE status='published' AND genres ILIKE $1 ORDER BY created_at DESC LIMIT $2 OFFSET $3`

func (r *ShowRepository) FindByGenre(ctx context.Context, genre string, limit, offset int) ([]*show.Show, error) {
	return r.queryShows(ctx, selectByGenre, "%"+genre+"%", limit, offset)
}

// FindFiltered runs a dynamic published-catalogue query with optional genre,
// show_type, year range, and age_rating constraints.
func (r *ShowRepository) FindFiltered(ctx context.Context, f show.ShowFilter) ([]*show.Show, error) {
	if f.Limit <= 0 {
		f.Limit = 20
	}
	args := []interface{}{}
	conds := []string{"status='published'"}
	nextP := func() string {
		args = append(args, nil) // placeholder, updated below
		return "$" + strconv.Itoa(len(args))
	}

	if f.Genre != "" {
		p := nextP()
		args[len(args)-1] = "%" + f.Genre + "%"
		conds = append(conds, "genres ILIKE "+p)
	}
	if f.ShowType != "" {
		p := nextP()
		args[len(args)-1] = f.ShowType
		conds = append(conds, "show_type="+p)
	}
	if f.YearFrom > 0 {
		p := nextP()
		args[len(args)-1] = f.YearFrom
		conds = append(conds, "year>="+p)
	}
	if f.YearTo > 0 {
		p := nextP()
		args[len(args)-1] = f.YearTo
		conds = append(conds, "year<="+p)
	}
	if f.AgeRating != "" {
		p := nextP()
		args[len(args)-1] = f.AgeRating
		conds = append(conds, "age_rating="+p)
	}

	limitP := nextP()
	args[len(args)-1] = f.Limit
	offsetP := nextP()
	args[len(args)-1] = f.Offset

	q := `SELECT id,show_type,title,tagline,description,genres,year,age_rating,director,"cast",
	             poster_url,banner_url,trailer_url,featured,status,created_at,updated_at
	      FROM shows
	      WHERE ` + strings.Join(conds, " AND ") + `
	      ORDER BY created_at DESC LIMIT ` + limitP + ` OFFSET ` + offsetP

	return r.queryShows(ctx, q, args...)
}

// Full-text search using the tsvector GIN index (migration 000004).
// ts_rank orders by relevance; plainto_tsquery handles natural phrases.
const searchShowsFTS = `
SELECT id,show_type,title,tagline,description,genres,year,age_rating,director,"cast",
       poster_url,banner_url,trailer_url,featured,status,created_at,updated_at
FROM shows
WHERE status='published'
  AND search_vector @@ plainto_tsquery('english', $1)
ORDER BY ts_rank(search_vector, plainto_tsquery('english', $1)) DESC
LIMIT $2`

// ILIKE fallback for very short queries that tsquery doesn't handle well.
const searchShowsILIKE = `
SELECT id,show_type,title,tagline,description,genres,year,age_rating,director,"cast",
       poster_url,banner_url,trailer_url,featured,status,created_at,updated_at
FROM shows
WHERE status='published'
  AND (title ILIKE $1 OR description ILIKE $1 OR "cast" ILIKE $1 OR director ILIKE $1)
ORDER BY title LIMIT $2`

func (r *ShowRepository) Search(ctx context.Context, query string, limit int) ([]*show.Show, error) {
	if len([]rune(query)) < 3 {
		return r.queryShows(ctx, searchShowsILIKE, "%"+query+"%", limit)
	}
	return r.queryShows(ctx, searchShowsFTS, query, limit)
}

// FindSimilar returns published shows that share at least one genre with the
// provided genres slice, excluding the show identified by excludeID.
// The query is built dynamically since the number of genres varies per show.
func (r *ShowRepository) FindSimilar(ctx context.Context, excludeID string, genres []string, limit int) ([]*show.Show, error) {
	if len(genres) == 0 {
		return r.queryShows(ctx, selectPublished, limit, 0)
	}

	// Build parameterised ILIKE conditions: genres ILIKE $2 OR genres ILIKE $3 …
	args := []interface{}{excludeID}
	conds := make([]string, len(genres))
	for i, g := range genres {
		args = append(args, "%"+g+"%")
		conds[i] = "genres ILIKE $" + strconv.Itoa(i+2)
	}
	args = append(args, limit)

	q := `SELECT id,title,tagline,description,genres,year,age_rating,director,"cast",
	             poster_url,banner_url,trailer_url,featured,status,created_at,updated_at
	      FROM shows
	      WHERE status='published' AND id!=$1
	        AND (` + strings.Join(conds, " OR ") + `)
	      ORDER BY updated_at DESC
	      LIMIT $` + strconv.Itoa(len(args))

	return r.queryShows(ctx, q, args...)
}

const countPublished = `SELECT COUNT(*) FROM shows WHERE status='published'`

func (r *ShowRepository) CountPublished(ctx context.Context) (int, error) {
	var n int
	err := r.pool.QueryRow(ctx, countPublished).Scan(&n)
	return n, err
}

func (r *ShowRepository) queryShows(ctx context.Context, query string, args ...interface{}) ([]*show.Show, error) {
	rows, err := r.pool.Query(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var result []*show.Show
	for rows.Next() {
		s, err := scanShow(rows)
		if err != nil {
			return nil, err
		}
		result = append(result, s)
	}
	return result, rows.Err()
}

func scanShow(row pgx.Row) (*show.Show, error) {
	var (
		idStr, showTypeStr, title, tagline, description, genresStr string
		year                                                         int
		ageRating, director, castStr                                 string
		posterURL, bannerURL, trailerURL, statusStr                  string
		featured                                                      bool
		createdAt, updatedAt                                          time.Time
	)
	err := row.Scan(
		&idStr, &showTypeStr, &title, &tagline, &description, &genresStr, &year,
		&ageRating, &director, &castStr,
		&posterURL, &bannerURL, &trailerURL,
		&featured, &statusStr, &createdAt, &updatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, show.ErrNotFound
		}
		return nil, err
	}

	genres := splitComma(genresStr)
	cast := splitComma(castStr)

	return show.Reconstitute(
		show.ShowID(idStr),
		show.ShowType(showTypeStr),
		title, tagline, description,
		genres, year, ageRating, director, cast,
		posterURL, bannerURL, trailerURL,
		featured, show.ShowStatus(statusStr),
		createdAt, updatedAt,
	), nil
}

// ── Episode repository ────────────────────────────────────────────────────────

type EpisodeRepository struct{ pool *pgxpool.Pool }

func NewEpisodeRepository(pool *pgxpool.Pool) *EpisodeRepository {
	return &EpisodeRepository{pool: pool}
}

const insertEpisode = `
INSERT INTO episodes
  (id,show_id,title,description,season_number,episode_number,duration_mins,
   video_key,video_key_hd,video_key_sd,thumbnail_url,intro_start,intro_end,status,published_at,created_at,updated_at)
VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17)`

func (r *EpisodeRepository) Save(ctx context.Context, e *show.Episode) error {
	_, err := r.pool.Exec(ctx, insertEpisode,
		e.ID().String(), e.ShowID().String(),
		e.Title(), e.Description(),
		e.SeasonNumber(), e.EpisodeNumber(), e.DurationMins(),
		e.VideoKey(), e.VideoKeyHD(), e.VideoKeySD(),
		e.ThumbnailURL(), e.IntroStart(), e.IntroEnd(),
		string(e.Status()), e.PublishedAt(),
		e.CreatedAt(), e.UpdatedAt(),
	)
	return err
}

const updateEpisode = `
UPDATE episodes
SET title=$1,description=$2,video_key=$3,video_key_hd=$4,video_key_sd=$5,thumbnail_url=$6,
    intro_start=$7,intro_end=$8,status=$9,published_at=$10,updated_at=$11
WHERE id=$12`

func (r *EpisodeRepository) Update(ctx context.Context, e *show.Episode) error {
	_, err := r.pool.Exec(ctx, updateEpisode,
		e.Title(), e.Description(), e.VideoKey(), e.VideoKeyHD(), e.VideoKeySD(),
		e.ThumbnailURL(), e.IntroStart(), e.IntroEnd(),
		string(e.Status()), e.PublishedAt(), e.UpdatedAt(),
		e.ID().String(),
	)
	return err
}

const selectEpisodeByID = `
SELECT id,show_id,title,description,season_number,episode_number,duration_mins,
       video_key,video_key_hd,video_key_sd,thumbnail_url,intro_start,intro_end,status,published_at,created_at,updated_at
FROM episodes WHERE id=$1`

func (r *EpisodeRepository) FindByID(ctx context.Context, id show.EpisodeID) (*show.Episode, error) {
	return scanEpisode(r.pool.QueryRow(ctx, selectEpisodeByID, id.String()))
}

const selectEpisodesByShow = `
SELECT id,show_id,title,description,season_number,episode_number,duration_mins,
       video_key,video_key_hd,video_key_sd,thumbnail_url,intro_start,intro_end,status,published_at,created_at,updated_at
FROM episodes WHERE show_id=$1
ORDER BY season_number,episode_number`

func (r *EpisodeRepository) FindByShowID(ctx context.Context, showID show.ShowID) ([]*show.Episode, error) {
	rows, err := r.pool.Query(ctx, selectEpisodesByShow, showID.String())
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var eps []*show.Episode
	for rows.Next() {
		ep, err := scanEpisode(rows)
		if err != nil {
			return nil, err
		}
		eps = append(eps, ep)
	}
	return eps, rows.Err()
}

const countEpisodes = `SELECT COUNT(*) FROM episodes WHERE show_id=$1 AND status='ready'`

func (r *EpisodeRepository) CountByShowID(ctx context.Context, showID show.ShowID) (int, error) {
	var n int
	err := r.pool.QueryRow(ctx, countEpisodes, showID.String()).Scan(&n)
	return n, err
}

func scanEpisode(row pgx.Row) (*show.Episode, error) {
	var (
		idStr, showIDStr, title, description string
		season, episodeNum, durationMins     int
		videoKey, videoKeyHD, videoKeySD     string
		thumbnailURL                         string
		introStart, introEnd                 int
		statusStr                            string
		publishedAt                          *time.Time
		createdAt, updatedAt                 time.Time
	)
	err := row.Scan(
		&idStr, &showIDStr, &title, &description,
		&season, &episodeNum, &durationMins,
		&videoKey, &videoKeyHD, &videoKeySD,
		&thumbnailURL, &introStart, &introEnd, &statusStr,
		&publishedAt, &createdAt, &updatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, show.ErrEpisodeNotFound
		}
		return nil, err
	}

	return show.ReconstituteEpisodeWithQuality(
		show.EpisodeID(idStr), show.ShowID(showIDStr),
		title, description,
		season, episodeNum, durationMins,
		videoKey, videoKeyHD, videoKeySD,
		thumbnailURL, introStart, introEnd,
		show.EpisodeStatus(statusStr),
		publishedAt, createdAt, updatedAt,
	), nil
}

// ScheduledShow is a lightweight view used by the admin calendar.
type ScheduledShow struct {
	ID        string
	Title     string
	Status    string
	PublishAt *time.Time
}

// AdminListScheduled returns all shows that have a publish_at set, ordered by
// publish_at ascending. Used by the admin calendar endpoint.
func (r *ShowRepository) AdminListScheduled(ctx context.Context) ([]ScheduledShow, error) {
	rows, err := r.pool.Query(ctx,
		`SELECT id, title, status, publish_at FROM shows WHERE publish_at IS NOT NULL ORDER BY publish_at ASC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var result []ScheduledShow
	for rows.Next() {
		var s ScheduledShow
		if err := rows.Scan(&s.ID, &s.Title, &s.Status, &s.PublishAt); err != nil {
			return nil, err
		}
		result = append(result, s)
	}
	if result == nil {
		result = []ScheduledShow{}
	}
	return result, rows.Err()
}

func (r *ShowRepository) SetPublishAt(ctx context.Context, id string, publishAt time.Time) error {
	_, err := r.pool.Exec(ctx,
		`UPDATE shows SET publish_at = $1, updated_at = NOW() WHERE id = $2`,
		publishAt, id,
	)
	return err
}

func (r *ShowRepository) PublishDueShows(ctx context.Context) ([]string, error) {
	rows, err := r.pool.Query(ctx,
		`UPDATE shows SET status = 'published', updated_at = NOW()
		 WHERE status = 'draft' AND publish_at IS NOT NULL AND publish_at <= NOW()
		 RETURNING id`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var ids []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		ids = append(ids, id)
	}
	return ids, rows.Err()
}

func splitComma(s string) []string {
	if s == "" {
		return nil
	}
	parts := strings.Split(s, ",")
	out := make([]string, 0, len(parts))
	for _, p := range parts {
		if t := strings.TrimSpace(p); t != "" {
			out = append(out, t)
		}
	}
	return out
}
