package command

import (
	"context"
	"time"

	"github.com/lukemakhanu/juno_stream/services/subscription/domain/account"
	"github.com/lukemakhanu/juno_stream/services/subscription/domain/subscription"
)

// DevCheckoutHandler bypasses Stripe for local development.
// It activates the subscription immediately and returns the success URL.
type DevCheckoutHandler struct {
	accounts      account.Repository
	plans         subscription.PlanRepository
	subscriptions subscription.Repository
}

func NewDevCheckoutHandler(
	accounts      account.Repository,
	plans         subscription.PlanRepository,
	subscriptions subscription.Repository,
) *DevCheckoutHandler {
	return &DevCheckoutHandler{accounts: accounts, plans: plans, subscriptions: subscriptions}
}

func (h *DevCheckoutHandler) Handle(ctx context.Context, cmd InitiateCheckoutCommand) (*InitiateCheckoutResult, error) {
	_, err := h.accounts.FindByID(ctx, account.AccountID(cmd.AccountID))
	if err != nil {
		return nil, err
	}

	plan, err := h.plans.FindByID(ctx, subscription.PlanID(cmd.PlanID))
	if err != nil {
		return nil, err
	}

	months := plan.IntervalMonths()
	if months == 0 {
		months = 1
	}
	now := time.Now().UTC()
	periodEnd := now.AddDate(0, months, 0)

	sub := subscription.Activate(
		cmd.AccountID, *plan,
		subscription.ProviderStripe, // reuse provider field; value doesn't affect logic
		"dev_sub_"+cmd.AccountID,
		"dev_cus_"+cmd.AccountID,
		now, periodEnd,
	)
	if err := h.subscriptions.Save(ctx, sub); err != nil {
		return nil, err
	}

	return &InitiateCheckoutResult{CheckoutURL: cmd.SuccessURL}, nil
}
