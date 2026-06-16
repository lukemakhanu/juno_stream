package command

import (
	"context"

	"github.com/lukemakhanu/juno_stream/services/identity/domain/user"
)

type ChangePasswordCommand struct {
	UserID          string
	CurrentPassword string
	NewPassword     string
}

type ChangePasswordHandler struct {
	users user.Repository
}

func NewChangePasswordHandler(users user.Repository) *ChangePasswordHandler {
	return &ChangePasswordHandler{users: users}
}

func (h *ChangePasswordHandler) Handle(ctx context.Context, cmd ChangePasswordCommand) error {
	id, err := user.UserIDFrom(cmd.UserID)
	if err != nil {
		return user.ErrNotFound
	}
	u, err := h.users.FindByID(ctx, id)
	if err != nil {
		return err
	}
	if err := u.Authenticate(cmd.CurrentPassword); err != nil {
		return user.ErrInvalidCredentials
	}
	if err := u.ChangePassword(cmd.NewPassword); err != nil {
		return err
	}
	return h.users.Update(ctx, u)
}
