package command

import (
	"context"

	"github.com/lukemakhanu/juno_stream/services/identity/domain/session"
)

type LogoutUserCommand struct {
	RefreshToken string
}

type LogoutUserHandler struct {
	sessions session.Repository
}

func NewLogoutUserHandler(sessions session.Repository) *LogoutUserHandler {
	return &LogoutUserHandler{sessions: sessions}
}

func (h *LogoutUserHandler) Handle(ctx context.Context, cmd LogoutUserCommand) error {
	return h.sessions.DeleteByRefreshToken(ctx, cmd.RefreshToken)
}
