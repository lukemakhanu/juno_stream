package query

import (
	"context"

	"github.com/lukemakhanu/juno_stream/services/identity/domain/user"
)

type LookupUserQuery struct {
	Email string
}

type LookupUserResult struct {
	UserID    string
	FirstName string
	LastName  string
}

type LookupUserHandler struct {
	users user.Repository
}

func NewLookupUserHandler(users user.Repository) *LookupUserHandler {
	return &LookupUserHandler{users: users}
}

func (h *LookupUserHandler) Handle(ctx context.Context, q LookupUserQuery) (*LookupUserResult, error) {
	email, err := user.NewEmail(q.Email)
	if err != nil {
		return nil, err
	}
	u, err := h.users.FindByEmail(ctx, email)
	if err != nil {
		return nil, err
	}
	return &LookupUserResult{
		UserID:    u.ID().String(),
		FirstName: u.FirstName(),
		LastName:  u.LastName(),
	}, nil
}
