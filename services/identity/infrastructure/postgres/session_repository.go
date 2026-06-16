package postgres

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/lukemakhanu/juno_stream/services/identity/domain/session"
	"github.com/lukemakhanu/juno_stream/services/identity/domain/user"
)

type SessionRepository struct {
	pool *pgxpool.Pool
}

func NewSessionRepository(pool *pgxpool.Pool) *SessionRepository {
	return &SessionRepository{pool: pool}
}

const insertSession = `
INSERT INTO sessions (id, user_id, refresh_token, user_agent, ip_address, expires_at, created_at)
VALUES ($1, $2, $3, $4, $5, $6, $7)`

func (r *SessionRepository) Save(ctx context.Context, s *session.Session) error {
	_, err := r.pool.Exec(ctx, insertSession,
		s.ID().String(),
		s.UserID().String(),
		s.RefreshToken(),
		s.UserAgent(),
		s.IPAddress(),
		s.ExpiresAt(),
		s.CreatedAt(),
	)
	return err
}

const updateSession = `
UPDATE sessions SET refresh_token=$1, expires_at=$2 WHERE id=$3`

func (r *SessionRepository) Update(ctx context.Context, s *session.Session) error {
	_, err := r.pool.Exec(ctx, updateSession,
		s.RefreshToken(),
		s.ExpiresAt(),
		s.ID().String(),
	)
	return err
}

const selectSessionByToken = `
SELECT id, user_id, refresh_token, user_agent, ip_address, expires_at, created_at
FROM sessions WHERE refresh_token=$1`

func (r *SessionRepository) FindByRefreshToken(ctx context.Context, token string) (*session.Session, error) {
	row := r.pool.QueryRow(ctx, selectSessionByToken, token)
	return scanSession(row)
}

const deleteSessionByToken = `DELETE FROM sessions WHERE refresh_token=$1`

func (r *SessionRepository) DeleteByRefreshToken(ctx context.Context, token string) error {
	_, err := r.pool.Exec(ctx, deleteSessionByToken, token)
	return err
}

const deleteSessionsForUser = `DELETE FROM sessions WHERE user_id=$1`

func (r *SessionRepository) DeleteAllForUser(ctx context.Context, userID string) error {
	_, err := r.pool.Exec(ctx, deleteSessionsForUser, userID)
	return err
}

func scanSession(row pgx.Row) (*session.Session, error) {
	var (
		idStr, userIDStr, refreshToken, userAgent, ipAddress string
		expiresAt, createdAt                                  time.Time
	)
	err := row.Scan(&idStr, &userIDStr, &refreshToken, &userAgent, &ipAddress, &expiresAt, &createdAt)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, session.ErrNotFound
		}
		return nil, err
	}

	userID, err := user.UserIDFrom(userIDStr)
	if err != nil {
		return nil, err
	}

	return session.Reconstitute(
		session.SessionID(idStr),
		userID,
		refreshToken, userAgent, ipAddress,
		expiresAt, createdAt,
	), nil
}
