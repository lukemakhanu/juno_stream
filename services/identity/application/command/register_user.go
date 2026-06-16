package command

import (
	"context"

	"github.com/lukemakhanu/juno_stream/services/identity/domain/user"
)

type RegisterUserCommand struct {
	FirstName string
	LastName  string
	Email     string
	Password  string
}

type RegisterUserResult struct {
	UserID string
	Email  string
}

type RegisterUserHandler struct {
	users user.Repository
}

func NewRegisterUserHandler(users user.Repository) *RegisterUserHandler {
	return &RegisterUserHandler{users: users}
}

func (h *RegisterUserHandler) Handle(ctx context.Context, cmd RegisterUserCommand) (*RegisterUserResult, error) {
	exists, err := h.users.ExistsByEmail(ctx, user.EmailFromStore(cmd.Email))
	if err != nil {
		return nil, err
	}
	if exists {
		return nil, user.ErrEmailAlreadyExists
	}

	u, err := user.Register(cmd.FirstName, cmd.LastName, cmd.Email, cmd.Password)
	if err != nil {
		return nil, err
	}

	if err := h.users.Save(ctx, u); err != nil {
		return nil, err
	}

	return &RegisterUserResult{
		UserID: u.ID().String(),
		Email:  u.Email().String(),
	}, nil
}
