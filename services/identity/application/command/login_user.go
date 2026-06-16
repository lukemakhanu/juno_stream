package command

import (
	"context"

	"github.com/lukemakhanu/juno_stream/services/identity/domain/session"
	"github.com/lukemakhanu/juno_stream/services/identity/domain/user"
)

type LoginUserCommand struct {
	Email     string
	Password  string
	UserAgent string
	IPAddress string
}

type LoginUserResult struct {
	AccessToken  string
	RefreshToken string
	UserID       string
}

// TokenIssuer is the port for generating short-lived access tokens.
// Implemented by infrastructure/token.JWTService.
type TokenIssuer interface {
	Issue(userID string, subscribed bool) (string, error)
}

// SubscriptionChecker returns whether a user currently has an active subscription.
// NoOpSubscriptionChecker is used when no subscription DB is configured (dev mode: always true).
type SubscriptionChecker interface {
	IsSubscribed(ctx context.Context, userID string) (bool, error)
}

// NoOpSubscriptionChecker allows all users in dev/test environments.
type NoOpSubscriptionChecker struct{}

func (NoOpSubscriptionChecker) IsSubscribed(_ context.Context, _ string) (bool, error) {
	return true, nil
}

type LoginUserHandler struct {
	users         user.Repository
	sessions      session.Repository
	tokens        TokenIssuer
	subscriptions SubscriptionChecker
}

func NewLoginUserHandler(users user.Repository, sessions session.Repository, tokens TokenIssuer, subscriptions SubscriptionChecker) *LoginUserHandler {
	return &LoginUserHandler{users: users, sessions: sessions, tokens: tokens, subscriptions: subscriptions}
}

func (h *LoginUserHandler) Handle(ctx context.Context, cmd LoginUserCommand) (*LoginUserResult, error) {
	email, err := user.NewEmail(cmd.Email)
	if err != nil {
		return nil, user.ErrInvalidCredentials
	}

	u, err := h.users.FindByEmail(ctx, email)
	if err != nil {
		// Return a generic error so callers cannot enumerate registered emails.
		return nil, user.ErrInvalidCredentials
	}

	if err := u.Authenticate(cmd.Password); err != nil {
		return nil, err
	}

	sess, err := session.New(u.ID(), cmd.UserAgent, cmd.IPAddress)
	if err != nil {
		return nil, err
	}

	if err := h.sessions.Save(ctx, sess); err != nil {
		return nil, err
	}

	subscribed, _ := h.subscriptions.IsSubscribed(ctx, u.ID().String())
	accessToken, err := h.tokens.Issue(u.ID().String(), subscribed)
	if err != nil {
		return nil, err
	}

	return &LoginUserResult{
		AccessToken:  accessToken,
		RefreshToken: sess.RefreshToken(),
		UserID:       u.ID().String(),
	}, nil
}
