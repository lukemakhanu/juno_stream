package command

import (
	"context"

	"github.com/lukemakhanu/juno_stream/services/subscription/domain/account"
)

type RemoveFamilyMemberCommand struct {
	AccountID    string
	RequestorID  string // must be the account owner
	MemberUserID string
}

type RemoveFamilyMemberHandler struct {
	accounts account.Repository
}

func NewRemoveFamilyMemberHandler(accounts account.Repository) *RemoveFamilyMemberHandler {
	return &RemoveFamilyMemberHandler{accounts: accounts}
}

func (h *RemoveFamilyMemberHandler) Handle(ctx context.Context, cmd RemoveFamilyMemberCommand) error {
	acc, err := h.accounts.FindByID(ctx, account.AccountID(cmd.AccountID))
	if err != nil {
		return err
	}

	if acc.OwnerID() != cmd.RequestorID {
		return account.ErrNotFound
	}

	if err := acc.RemoveMember(cmd.MemberUserID); err != nil {
		return err
	}

	return h.accounts.Update(ctx, acc)
}
