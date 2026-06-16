package command

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"time"

	"github.com/lukemakhanu/juno_stream/services/identity/domain/user"
)

type ForgotPasswordCommand struct {
	Email  string
	AppURL string // e.g. http://localhost:5174
}

type PasswordResetRepository interface {
	CreateResetToken(ctx context.Context, token, userID string, expiresAt time.Time) error
	FindResetToken(ctx context.Context, token string) (userID string, expiresAt time.Time, used bool, err error)
	MarkResetTokenUsed(ctx context.Context, token string) error
}

// PasswordResetMailer delivers the password-reset email to the user.
// The identity service injects an SMTP or console implementation.
type PasswordResetMailer interface {
	SendPasswordReset(toEmail, firstName, resetURL string) error
}

type ForgotPasswordHandler struct {
	users  user.Repository
	tokens PasswordResetRepository
	mailer PasswordResetMailer
}

func NewForgotPasswordHandler(
	users user.Repository,
	tokens PasswordResetRepository,
	mailer PasswordResetMailer,
) *ForgotPasswordHandler {
	return &ForgotPasswordHandler{users: users, tokens: tokens, mailer: mailer}
}

func (h *ForgotPasswordHandler) Handle(ctx context.Context, cmd ForgotPasswordCommand) error {
	email, err := user.NewEmail(cmd.Email)
	if err != nil {
		return nil // silently ignore — don't reveal if email exists
	}

	u, err := h.users.FindByEmail(ctx, email)
	if err != nil {
		return nil // user not found — still return nil to avoid enumeration
	}

	b := make([]byte, 32)
	if _, err := rand.Read(b); err != nil {
		return err
	}
	token := hex.EncodeToString(b)
	expiresAt := time.Now().UTC().Add(time.Hour)

	if err := h.tokens.CreateResetToken(ctx, token, u.ID().String(), expiresAt); err != nil {
		return err
	}

	resetURL := cmd.AppURL + "/reset-password?token=" + token
	// Send asynchronously so the HTTP handler returns immediately.
	// Errors are non-fatal (user can request another link).
	go func() {
		_ = h.mailer.SendPasswordReset(cmd.Email, u.FirstName(), resetURL)
	}()

	return nil
}
