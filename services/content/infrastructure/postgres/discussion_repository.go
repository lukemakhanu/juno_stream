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
	ID               string
	EpisodeID        string
	ShowID           string
	ShowTitle        string
	EpisodeTitle     string
	UserID           string
	Body             string
	IsSpoiler        bool
	Flagged          bool
	FlagReason       string
	ModerationStatus string
	CreatedAt        time.Time
}

// AdminListComments returns all comments across all episodes, with optional
// search and flagged-only filters, paginated.
func (r *DiscussionRepository) AdminListComments(ctx context.Context, q string, flaggedOnly bool, limit, offset int) ([]AdminComment, int, error) {
	base := `FROM episode_comments ec
JOIN episodes e ON e.id = ec.episode_id
JOIN shows    s ON s.id = e.show_id`

	var args []any
	var where []string
	if q != "" {
		args = append(args, "%"+q+"%")
		where = append(where, "ec.body ILIKE $"+strconv.Itoa(len(args)))
	}
	if flaggedOnly {
		where = append(where, "ec.flagged = true")
	}
	whereClause := ""
	if len(where) > 0 {
		whereClause = " WHERE " + joinAnd(where)
	}

	var total int
	if err := r.pool.QueryRow(ctx, "SELECT COUNT(*) "+base+whereClause, args...).Scan(&total); err != nil {
		return nil, 0, err
	}

	args = append(args, limit, offset)
	lp := strconv.Itoa(len(args) - 1)
	op := strconv.Itoa(len(args))

	dataQuery := `SELECT ec.id, ec.episode_id, s.id, s.title, e.title, ec.user_id, ec.body, ec.spoiler,
		ec.flagged, ec.flag_reason, ec.moderation_status, ec.created_at ` +
		base + whereClause +
		" ORDER BY ec.created_at DESC LIMIT $" + lp + " OFFSET $" + op

	rows, err := r.pool.Query(ctx, dataQuery, args...)
	if err != nil {
		return nil, 0, err
	}
	defer rows.Close()

	var result []AdminComment
	for rows.Next() {
		var c AdminComment
		if err := rows.Scan(&c.ID, &c.EpisodeID, &c.ShowID, &c.ShowTitle, &c.EpisodeTitle,
			&c.UserID, &c.Body, &c.IsSpoiler, &c.Flagged, &c.FlagReason, &c.ModerationStatus, &c.CreatedAt); err != nil {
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

// AdminModerateComment updates the moderation_status of a comment.
func (r *DiscussionRepository) AdminModerateComment(ctx context.Context, commentID, status string) error {
	_, err := r.pool.Exec(ctx,
		`UPDATE episode_comments SET moderation_status=$1 WHERE id=$2`, status, commentID,
	)
	return err
}

// FlagComment marks a comment as flagged by a user.
func (r *DiscussionRepository) FlagComment(ctx context.Context, commentID, reason string) error {
	_, err := r.pool.Exec(ctx,
		`UPDATE episode_comments SET flagged=true, flag_reason=$1 WHERE id=$2`, reason, commentID,
	)
	return err
}

func joinAnd(parts []string) string {
	out := ""
	for i, p := range parts {
		if i > 0 {
			out += " AND "
		}
		out += p
	}
	return out
}
