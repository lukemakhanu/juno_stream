package postgres

import (
	"context"
	"strconv"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

type Comment struct {
	ID          string
	EpisodeID   string
	UserID      string
	DisplayName string
	Body        string
	Spoiler     bool
	CreatedAt   time.Time
}

type DiscussionRepository struct{ pool *pgxpool.Pool }

func NewDiscussionRepository(pool *pgxpool.Pool) *DiscussionRepository {
	return &DiscussionRepository{pool: pool}
}

func (r *DiscussionRepository) Add(ctx context.Context, id, episodeID, userID, displayName, body string, spoiler bool) error {
	_, err := r.pool.Exec(ctx,
		`INSERT INTO episode_comments (id, episode_id, user_id, display_name, body, spoiler, created_at)
		 VALUES ($1,$2,$3,$4,$5,$6,$7)`,
		id, episodeID, userID, displayName, body, spoiler, time.Now().UTC(),
	)
	return err
}

func (r *DiscussionRepository) List(ctx context.Context, episodeID string, limit, offset int) ([]Comment, error) {
	rows, err := r.pool.Query(ctx,
		`SELECT id, episode_id, user_id, display_name, body, spoiler, created_at
		 FROM episode_comments WHERE episode_id=$1
		 ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
		episodeID, limit, offset,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var result []Comment
	for rows.Next() {
		var c Comment
		if err := rows.Scan(&c.ID, &c.EpisodeID, &c.UserID, &c.DisplayName, &c.Body, &c.Spoiler, &c.CreatedAt); err != nil {
			return nil, err
		}
		result = append(result, c)
	}
	return result, rows.Err()
}

func (r *DiscussionRepository) Delete(ctx context.Context, commentID, userID string) error {
	_, err := r.pool.Exec(ctx,
		`DELETE FROM episode_comments WHERE id=$1 AND user_id=$2`,
		commentID, userID,
	)
	return err
}

// AdminComment is a comment row returned by the admin list endpoint, enriched
// with show and episode context.
type AdminComment struct {
	ID           string
	EpisodeID    string
	ShowID       string
	ShowTitle    string
	EpisodeTitle string
	UserID       string
	Body         string
	IsSpoiler    bool
	CreatedAt    time.Time
}

// AdminListComments returns all comments across all episodes, optionally
// filtered by a body search term, with pagination. It also returns the total
// count matching the filter (before paging).
func (r *DiscussionRepository) AdminListComments(ctx context.Context, q string, limit, offset int) ([]AdminComment, int, error) {
	base := `FROM episode_comments ec
JOIN episodes e ON e.id = ec.episode_id
JOIN shows    s ON s.id = e.show_id`

	var countArgs []any
	countWhere := ""
	if q != "" {
		countWhere = " WHERE ec.body ILIKE $1"
		countArgs = append(countArgs, "%"+q+"%")
	}

	var total int
	if err := r.pool.QueryRow(ctx, "SELECT COUNT(*) "+base+countWhere, countArgs...).Scan(&total); err != nil {
		return nil, 0, err
	}

	var dataArgs []any
	dataWhere := ""
	if q != "" {
		dataWhere = " WHERE ec.body ILIKE $1"
		dataArgs = append(dataArgs, "%"+q+"%")
	}
	dataArgs = append(dataArgs, limit, offset)
	lp := strconv.Itoa(len(dataArgs) - 1)
	op := strconv.Itoa(len(dataArgs))

	dataQuery := "SELECT ec.id, ec.episode_id, s.id, s.title, e.title, ec.user_id, ec.body, ec.spoiler, ec.created_at " +
		base + dataWhere +
		" ORDER BY ec.created_at DESC" +
		" LIMIT $" + lp + " OFFSET $" + op

	rows, err := r.pool.Query(ctx, dataQuery, dataArgs...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	var result []AdminComment
	for rows.Next() {
		var c AdminComment
		if err := rows.Scan(&c.ID, &c.EpisodeID, &c.ShowID, &c.ShowTitle, &c.EpisodeTitle,
			&c.UserID, &c.Body, &c.IsSpoiler, &c.CreatedAt); err != nil {
			return nil, 0, err
		}
		result = append(result, c)
	}
	if result == nil {
		result = []AdminComment{}
	}
	return result, total, rows.Err()
}

// AdminDeleteComment deletes any comment by ID without an ownership check.
func (r *DiscussionRepository) AdminDeleteComment(ctx context.Context, commentID string) error {
	_, err := r.pool.Exec(ctx, `DELETE FROM episode_comments WHERE id=$1`, commentID)
	return err
}
