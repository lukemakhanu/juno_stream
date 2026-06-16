package command

import (
	"context"

	"github.com/lukemakhanu/juno_stream/services/identity/domain/session"
)

type RefreshTokenCommand struct {
	RefreshToken string
}

type RefreshTokenResult struct {
	AccessToken  string
	RefreshToken string
}

type RefreshTokenHandler struct {
	sessions      session.Repository
	tokens        TokenIssuer
	subscriptions SubscriptionChecker
}

func NewRefreshTokenHandler(sessions session.Repository, tokens TokenIssuer, subscriptions SubscriptionChecker) *RefreshTokenHandler {
	return &RefreshTokenHandler{sessions: sessions, tokens: tokens, subscriptions: subscriptions}
}

func (h *RefreshTokenHandler) Handle(ctx context.Context, cmd RefreshTokenCommand) (*RefreshTokenResult, error) {
	sess, err := h.sessions.FindByRefreshToken(ctx, cmd.RefreshToken)
	if err != nil {
		return nil, session.ErrNotFound
	}

	if sess.IsExpired() {
		_ = h.sessions.DeleteByRefreshToken(ctx, cmd.RefreshToken)
		return nil, session.ErrExpired
	}

	if err := sess.Renew(); err != nil {
		return nil, err
	}

	if err := h.sessions.Update(ctx, sess); err != nil {
		return nil, err
	}

	subscribed, _ := h.subscriptions.IsSubscribed(ctx, sess.UserID().String())
	accessToken, err := h.tokens.Issue(sess.UserID().String(), subscribed)
	if err != nil {
		return nil, err
	}

	return &RefreshTokenResult{
		AccessToken:  accessToken,
		RefreshToken: sess.RefreshToken(),
	}, nil
}
