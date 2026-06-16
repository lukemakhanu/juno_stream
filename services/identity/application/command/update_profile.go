package command

import (
	"context"

	"github.com/lukemakhanu/juno_stream/services/identity/domain/user"
)

type UpdateProfileCommand struct {
	UserID    string
	FirstName string
	LastName  string
}

type UpdateProfileHandler struct {
	users user.Repository
}

func NewUpdateProfileHandler(users user.Repository) *UpdateProfileHandler {
	return &UpdateProfileHandler{users: users}
}

func (h *UpdateProfileHandler) Handle(ctx context.Context, cmd UpdateProfileCommand) error {
	id, err := user.UserIDFrom(cmd.UserID)
	if err != nil {
		return user.ErrNotFound
	}
	u, err := h.users.FindByID(ctx, id)
	if err != nil {
		return err
	}
	if err := u.UpdateName(cmd.FirstName, cmd.LastName); err != nil {
		return err
	}
	return h.users.Update(ctx, u)
}
