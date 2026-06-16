package command

import (
	"context"

	"github.com/lukemakhanu/juno_stream/services/subscription/domain/account"
)

type CreateAccountCommand struct {
	OwnerUserID string
}

type CreateAccountResult struct {
	AccountID string
}

type CreateAccountHandler struct {
	accounts account.Repository
}

func NewCreateAccountHandler(accounts account.Repository) *CreateAccountHandler {
	return &CreateAccountHandler{accounts: accounts}
}

func (h *CreateAccountHandler) Handle(ctx context.Context, cmd CreateAccountCommand) (*CreateAccountResult, error) {
	exists, err := h.accounts.ExistsByOwnerUserID(ctx, cmd.OwnerUserID)
	if err != nil {
		return nil, err
	}
	if exists {
		return nil, account.ErrAlreadyExists
	}

	acc, err := account.Open(cmd.OwnerUserID)
	if err != nil {
		return nil, err
	}

	if err := h.accounts.Save(ctx, acc); err != nil {
		return nil, err
	}

	return &CreateAccountResult{AccountID: acc.ID().String()}, nil
}
