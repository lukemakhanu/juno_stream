package command

import (
	"context"
	"errors"

	"github.com/lukemakhanu/juno_stream/services/subscription/domain/subscription"
)

// StripeCancelPort cancels a Stripe subscription at period end.
// Pass nil when the subscription was paid via M-Pesa.
type StripeCancelPort interface {
	CancelAtPeriodEnd(ctx context.Context, stripeSubID string) error
}

type CancelSubscriptionCommand struct {
	AccountID   string
	RequestorID string // must be the account owner
}

type CancelSubscriptionHandler struct {
	subscriptions subscription.Repository
	stripe        StripeCancelPort // may be nil for M-Pesa subscriptions
}

func NewCancelSubscriptionHandler(subscriptions subscription.Repository, stripe StripeCancelPort) *CancelSubscriptionHandler {
	return &CancelSubscriptionHandler{subscriptions: subscriptions, stripe: stripe}
}

func (h *CancelSubscriptionHandler) Handle(ctx context.Context, cmd CancelSubscriptionCommand) error {
	sub, err := h.subscriptions.FindByAccountID(ctx, cmd.AccountID)
	if err != nil {
		return err
	}

	// For Stripe subscriptions, cancel via API so billing stops at period end.
	if sub.PaymentProvider() == subscription.ProviderStripe {
		if h.stripe == nil {
			return errors.New("Stripe is not configured")
		}
		if err := h.stripe.CancelAtPeriodEnd(ctx, sub.StripeSubID()); err != nil {
			return err
		}
	}
	// M-Pesa subscriptions don't auto-renew so we just mark cancel_at_period_end locally.

	if err := sub.ScheduleCancel(); err != nil {
		return err
	}

	return h.subscriptions.Update(ctx, sub)
}
