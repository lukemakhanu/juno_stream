package session

import (
	"crypto/rand"
	"encoding/hex"
	"errors"
	"time"

	"github.com/google/uuid"
	"github.com/lukemakhanu/juno_stream/services/identity/domain/user"
)

const (
	tokenBytes = 32
	ttl        = 30 * 24 * time.Hour // 30 days
)

// SessionID uniquely identifies a refresh session.
type SessionID string

func newSessionID() SessionID { return SessionID(uuid.New().String()) }
func (s SessionID) String() string { return string(s) }

// Session represents a user's refresh-token session.
type Session struct {
	id           SessionID
	userID       user.UserID
	refreshToken string
	userAgent    string
	ipAddress    string
	expiresAt    time.Time
	createdAt    time.Time
}

// New creates a fresh session for the given user.
func New(userID user.UserID, userAgent, ipAddress string) (*Session, error) {
	tok, err := generateToken()
	if err != nil {
		return nil, err
	}
	now := time.Now().UTC()
	return &Session{
		id:           newSessionID(),
		userID:       userID,
		refreshToken: tok,
		userAgent:    userAgent,
		ipAddress:    ipAddress,
		expiresAt:    now.Add(ttl),
		createdAt:    now,
	}, nil
}

// Reconstitute rebuilds a Session from stored data.
func Reconstitute(
	id SessionID,
	userID user.UserID,
	refreshToken, userAgent, ipAddress string,
	expiresAt, createdAt time.Time,
) *Session {
	return &Session{
		id:           id,
		userID:       userID,
		refreshToken: refreshToken,
		userAgent:    userAgent,
		ipAddress:    ipAddress,
		expiresAt:    expiresAt,
		createdAt:    createdAt,
	}
}

// Renew rotates the refresh token and extends the TTL.
func (s *Session) Renew() error {
	tok, err := generateToken()
	if err != nil {
		return err
	}
	s.refreshToken = tok
	s.expiresAt = time.Now().UTC().Add(ttl)
	return nil
}

func (s *Session) IsExpired() bool { return time.Now().UTC().After(s.expiresAt) }

func (s *Session) ID() SessionID         { return s.id }
func (s *Session) UserID() user.UserID   { return s.userID }
func (s *Session) RefreshToken() string  { return s.refreshToken }
func (s *Session) UserAgent() string     { return s.userAgent }
func (s *Session) IPAddress() string     { return s.ipAddress }
func (s *Session) ExpiresAt() time.Time  { return s.expiresAt }
func (s *Session) CreatedAt() time.Time  { return s.createdAt }

func generateToken() (string, error) {
	b := make([]byte, tokenBytes)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return hex.EncodeToString(b), nil
}

var (
	ErrNotFound = errors.New("session not found")
	ErrExpired  = errors.New("session has expired")
)
