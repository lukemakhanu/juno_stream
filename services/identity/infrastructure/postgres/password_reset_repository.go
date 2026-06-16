package postgres

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

type PasswordResetRepository struct {
	db *pgxpool.Pool
}

func NewPasswordResetRepository(db *pgxpool.Pool) *PasswordResetRepository {
	return &PasswordResetRepository{db: db}
}

func (r *PasswordResetRepository) CreateResetToken(ctx context.Context, token, userID string, expiresAt time.Time) error {
	_, err := r.db.Exec(ctx,
		`INSERT INTO password_reset_tokens (token, user_id, expires_at) VALUES ($1, $2, $3)`,
		token, userID, expiresAt,
	)
	return err
}

func (r *PasswordResetRepository) FindResetToken(ctx context.Context, token string) (userID string, expiresAt time.Time, used bool, err error) {
	err = r.db.QueryRow(ctx,
		`SELECT user_id, expires_at, used FROM password_reset_tokens WHERE token = $1`,
		token,
	).Scan(&userID, &expiresAt, &used)
	return
}

func (r *PasswordResetRepository) MarkResetTokenUsed(ctx context.Context, token string) error {
	_, err := r.db.Exec(ctx,
		`UPDATE password_reset_tokens SET used = TRUE WHERE token = $1`,
		token,
	)
	return err
}
