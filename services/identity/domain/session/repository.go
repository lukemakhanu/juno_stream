package session

import "context"

// Repository defines persistence operations for Session.
type Repository interface {
	Save(ctx context.Context, s *Session) error
	Update(ctx context.Context, s *Session) error
	FindByRefreshToken(ctx context.Context, token string) (*Session, error)
	DeleteByRefreshToken(ctx context.Context, token string) error
	DeleteAllForUser(ctx context.Context, userID string) error
}
