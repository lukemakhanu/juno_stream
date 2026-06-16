package command

import (
	"context"

	"github.com/lukemakhanu/juno_stream/services/subscription/domain/account"
)

type AddFamilyMemberCommand struct {
	AccountID   string
	RequestorID string // must be the account owner
	MemberUserID string
}

type AddFamilyMemberHandler struct {
	accounts account.Repository
}

func NewAddFamilyMemberHandler(accounts account.Repository) *AddFamilyMemberHandler {
	return &AddFamilyMemberHandler{accounts: accounts}
}

func (h *AddFamilyMemberHandler) Handle(ctx context.Context, cmd AddFamilyMemberCommand) error {
	acc, err := h.accounts.FindByID(ctx, account.AccountID(cmd.AccountID))
	if err != nil {
		return err
	}

	if acc.OwnerID() != cmd.RequestorID {
		return account.ErrNotFound // hide account existence from non-owners
	}

	if err := acc.AddMember(cmd.MemberUserID); err != nil {
		return err
	}

	return h.accounts.Update(ctx, acc)
}
