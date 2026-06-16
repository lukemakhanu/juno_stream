package command

import (
	"context"
	"time"

	"github.com/lukemakhanu/juno_stream/services/subscription/domain/account"
	"github.com/lukemakhanu/juno_stream/services/subscription/domain/subscription"
)

// StripeCheckoutPort is the port for initiating a Stripe checkout session.
// Implemented by infrastructure/stripe.Client.
type StripeCheckoutPort interface {
	CreateCheckoutSession(ctx context.Context, accountID, stripePriceID, successURL, cancelURL string) (string, error)
}

// CheckoutPort is satisfied by both InitiateCheckoutHandler and DevCheckoutHandler.
type CheckoutPort interface {
	Handle(ctx context.Context, cmd InitiateCheckoutCommand) (*InitiateCheckoutResult, error)
}

type InitiateCheckoutCommand struct {
	AccountID  string
	PlanID     string
	SuccessURL string
	CancelURL  string
}

type InitiateCheckoutResult struct {
	CheckoutURL string
}

type InitiateCheckoutHandler struct {
	accounts account.Repository
	plans    subscription.PlanRepository
	stripe   StripeCheckoutPort
}

func NewInitiateCheckoutHandler(
	accounts account.Repository,
	plans    subscription.PlanRepository,
	stripe   StripeCheckoutPort,
) *InitiateCheckoutHandler {
	return &InitiateCheckoutHandler{accounts: accounts, plans: plans, stripe: stripe}
}

func (h *InitiateCheckoutHandler) Handle(ctx context.Context, cmd InitiateCheckoutCommand) (*InitiateCheckoutResult, error) {
	acc, err := h.accounts.FindByID(ctx, account.AccountID(cmd.AccountID))
	if err != nil {
		return nil, err
	}
	if !acc.IsActive() {
		return nil, account.ErrNotFound
	}

	plan, err := h.plans.FindByID(ctx, subscription.PlanID(cmd.PlanID))
	if err != nil {
		return nil, err
	}

	checkoutURL, err := h.stripe.CreateCheckoutSession(ctx, acc.ID().String(), plan.StripePriceID(), cmd.SuccessURL, cmd.CancelURL)
	if err != nil {
		return nil, err
	}

	return &InitiateCheckoutResult{CheckoutURL: checkoutURL}, nil
}

// ActivateSubscriptionCommand is called by the Stripe webhook handler when
// a checkout.session.completed or customer.subscription.updated event fires.
type ActivateSubscriptionCommand struct {
	AccountID        string
	PlanID           string
	StripeSubID      string
	StripeCustomerID string
	PeriodStart      time.Time
	PeriodEnd        time.Time
}

type ActivateSubscriptionHandler struct {
	accounts      account.Repository
	subscriptions subscription.Repository
	plans         subscription.PlanRepository
}

func NewActivateSubscriptionHandler(
	accounts      account.Repository,
	subscriptions subscription.Repository,
	plans         subscription.PlanRepository,
) *ActivateSubscriptionHandler {
	return &ActivateSubscriptionHandler{accounts: accounts, subscriptions: subscriptions, plans: plans}
}

func (h *ActivateSubscriptionHandler) Handle(ctx context.Context, cmd ActivateSubscriptionCommand) error {
	_, err := h.accounts.FindByID(ctx, account.AccountID(cmd.AccountID))
	if err != nil {
		return err
	}

	plan, err := h.plans.FindByID(ctx, subscription.PlanID(cmd.PlanID))
	if err != nil {
		return err
	}

	sub := subscription.Activate(cmd.AccountID, *plan, subscription.ProviderStripe, cmd.StripeSubID, cmd.StripeCustomerID, cmd.PeriodStart, cmd.PeriodEnd)
	return h.subscriptions.Save(ctx, sub)
}
