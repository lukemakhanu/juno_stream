package command

import (
	"context"
	"time"

	"github.com/lukemakhanu/juno_stream/services/subscription/domain/payment"
	"github.com/lukemakhanu/juno_stream/services/subscription/domain/subscription"
)

// HandleMpesaCallbackCommand carries the parsed fields from a Daraja STK callback.
type HandleMpesaCallbackCommand struct {
	CheckoutRequestID string
	MerchantRequestID string
	ResultCode        string // "0" = success
	ResultDesc        string
	MpesaReceipt      string
	AmountKES         int64
}

type HandleMpesaCallbackHandler struct {
	payments      payment.Repository
	subscriptions subscription.Repository
	plans         subscription.PlanRepository
}

func NewHandleMpesaCallbackHandler(
	payments      payment.Repository,
	subscriptions subscription.Repository,
	plans         subscription.PlanRepository,
) *HandleMpesaCallbackHandler {
	return &HandleMpesaCallbackHandler{
		payments:      payments,
		subscriptions: subscriptions,
		plans:         plans,
	}
}

func (h *HandleMpesaCallbackHandler) Handle(ctx context.Context, cmd HandleMpesaCallbackCommand) error {
	pmt, err := h.payments.FindByCheckoutRequestID(ctx, cmd.CheckoutRequestID)
	if err != nil {
		return err
	}

	if cmd.ResultCode == "0" {
		pmt.Complete(cmd.MpesaReceipt, cmd.ResultCode, cmd.ResultDesc)
	} else {
		pmt.Fail(cmd.ResultCode, cmd.ResultDesc)
	}

	if err := h.payments.Update(ctx, pmt); err != nil {
		return err
	}

	// Only activate the subscription on a successful payment.
	if !pmt.IsSuccessful() {
		return nil
	}

	plan, err := h.plans.FindByID(ctx, subscription.PlanID(pmt.PlanID()))
	if err != nil {
		return err
	}

	now := time.Now().UTC()
	periodEnd := now.AddDate(0, plan.IntervalMonths(), 0)

	// Check if there's an existing subscription to renew, otherwise create a new one.
	existing, err := h.subscriptions.FindByAccountID(ctx, pmt.AccountID())
	if err == nil {
		// Renewal: extend the period.
		existing.MarkActive(now, periodEnd)
		return h.subscriptions.Update(ctx, existing)
	}

	// New subscription.
	sub := subscription.Activate(
		pmt.AccountID(),
		*plan,
		subscription.ProviderMpesa,
		"", "", // no Stripe IDs for M-Pesa
		now,
		periodEnd,
	)
	return h.subscriptions.Save(ctx, sub)
}
