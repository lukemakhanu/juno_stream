package postgres

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

type Profile struct {
	ID          string
	UserID      string
	Name        string
	AvatarColor string
	CreatedAt   time.Time
}

type ProfileRepository struct{ pool *pgxpool.Pool }

func NewProfileRepository(pool *pgxpool.Pool) *ProfileRepository {
	return &ProfileRepository{pool: pool}
}

func (r *ProfileRepository) Create(ctx context.Context, id, userID, name, avatarColor string) error {
	_, err := r.pool.Exec(ctx,
		`INSERT INTO profiles (id, user_id, name, avatar_color, created_at) VALUES ($1,$2,$3,$4,$5)`,
		id, userID, name, avatarColor, time.Now().UTC(),
	)
	return err
}

func (r *ProfileRepository) ListByUser(ctx context.Context, userID string) ([]Profile, error) {
	rows, err := r.pool.Query(ctx,
		`SELECT id, user_id, name, avatar_color, created_at FROM profiles WHERE user_id=$1 ORDER BY created_at ASC`,
		userID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var result []Profile
	for rows.Next() {
		var p Profile
		if err := rows.Scan(&p.ID, &p.UserID, &p.Name, &p.AvatarColor, &p.CreatedAt); err != nil {
			return nil, err
		}
		result = append(result, p)
	}
	return result, rows.Err()
}

func (r *ProfileRepository) Delete(ctx context.Context, profileID, userID string) error {
	res, err := r.pool.Exec(ctx,
		`DELETE FROM profiles WHERE id=$1 AND user_id=$2`, profileID, userID,
	)
	if err != nil {
		return err
	}
	if res.RowsAffected() == 0 {
		return errors.New("profile not found")
	}
	return nil
}

func (r *ProfileRepository) CountByUser(ctx context.Context, userID string) (int, error) {
	var n int
	err := r.pool.QueryRow(ctx, `SELECT COUNT(*) FROM profiles WHERE user_id=$1`, userID).Scan(&n)
	return n, err
}
