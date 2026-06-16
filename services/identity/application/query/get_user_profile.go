package query

import (
	"context"
	"time"

	"github.com/lukemakhanu/juno_stream/services/identity/domain/user"
)

type GetUserProfileQuery struct {
	UserID string
}

type UserProfileResult struct {
	UserID    string
	Email     string
	FirstName string
	LastName  string
	Status    string
	CreatedAt time.Time
}

type GetUserProfileHandler struct {
	users user.Repository
}

func NewGetUserProfileHandler(users user.Repository) *GetUserProfileHandler {
	return &GetUserProfileHandler{users: users}
}

func (h *GetUserProfileHandler) Handle(ctx context.Context, q GetUserProfileQuery) (*UserProfileResult, error) {
	id, err := user.UserIDFrom(q.UserID)
	if err != nil {
		return nil, user.ErrNotFound
	}

	u, err := h.users.FindByID(ctx, id)
	if err != nil {
		return nil, err
	}

	return &UserProfileResult{
		UserID:    u.ID().String(),
		Email:     u.Email().String(),
		FirstName: u.FirstName(),
		LastName:  u.LastName(),
		Status:    string(u.Status()),
		CreatedAt: u.CreatedAt(),
	}, nil
}
