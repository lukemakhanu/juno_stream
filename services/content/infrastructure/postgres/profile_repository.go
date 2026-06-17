package postgres

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

type Profile struct {
	ID           string
	UserID       string
	Name         string
	AvatarColor  string
	MaxAgeRating string
	HasPIN       bool
	CreatedAt    time.Time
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
		`SELECT id, user_id, name, avatar_color, max_age_rating, (pin_hash <> '') AS has_pin, created_at
		 FROM profiles WHERE user_id=$1 ORDER BY created_at ASC`,
		userID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var result []Profile
	for rows.Next() {
		var p Profile
		if err := rows.Scan(&p.ID, &p.UserID, &p.Name, &p.AvatarColor, &p.MaxAgeRating, &p.HasPIN, &p.CreatedAt); err != nil {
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

// ── Parental controls ─────────────────────────────────────────────────────────

func hashPIN(pin string) string {
	h := sha256.Sum256([]byte(pin))
	return hex.EncodeToString(h[:])
}

func (r *ProfileRepository) SetParentalControls(ctx context.Context, profileID, userID, pin, maxAgeRating string) error {
	_, err := r.pool.Exec(ctx,
		`UPDATE profiles SET pin_hash=$1, max_age_rating=$2 WHERE id=$3 AND user_id=$4`,
		hashPIN(pin), maxAgeRating, profileID, userID,
	)
	return err
}

func (r *ProfileRepository) VerifyPIN(ctx context.Context, profileID, pin string) (bool, error) {
	var stored string
	err := r.pool.QueryRow(ctx, `SELECT pin_hash FROM profiles WHERE id=$1`, profileID).Scan(&stored)
	if err != nil {
		return false, err
	}
	return stored == hashPIN(pin), nil
}

func (r *ProfileRepository) GetMaxAgeRating(ctx context.Context, profileID string) (string, error) {
	var rating string
	err := r.pool.QueryRow(ctx, `SELECT max_age_rating FROM profiles WHERE id=$1`, profileID).Scan(&rating)
	return rating, err
}
