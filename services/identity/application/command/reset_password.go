package command

import (
	"context"
	"errors"
	"time"

	"github.com/lukemakhanu/juno_stream/services/identity/domain/user"
)

var ErrTokenInvalid = errors.New("reset token is invalid or expired")

type ResetPasswordCommand struct {
	Token    string
	Password string
}

type ResetPasswordHandler struct {
	users  user.Repository
	tokens PasswordResetRepository
}

func NewResetPasswordHandler(users user.Repository, tokens PasswordResetRepository) *ResetPasswordHandler {
	return &ResetPasswordHandler{users: users, tokens: tokens}
}

func (h *ResetPasswordHandler) Handle(ctx context.Context, cmd ResetPasswordCommand) error {
	userID, expiresAt, used, err := h.tokens.FindResetToken(ctx, cmd.Token)
	if err != nil || used || time.Now().UTC().After(expiresAt) {
		return ErrTokenInvalid
	}

	u, err := h.users.FindByID(ctx, user.UserID(userID))
	if err != nil {
		return ErrTokenInvalid
	}

	if err := u.ChangePassword(cmd.Password); err != nil {
		return err
	}

	if err := h.users.Update(ctx, u); err != nil {
		return err
	}

	return h.tokens.MarkResetTokenUsed(ctx, cmd.Token)
}
