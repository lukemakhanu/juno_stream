package http

import (
	"context"
	"encoding/json"
	"io"
	"log"
	"net/http"
	"time"

	stripelib "github.com/stripe/stripe-go/v79"
	"github.com/stripe/stripe-go/v79/webhook"

	"github.com/lukemakhanu/juno_stream/services/subscription/application/command"
	"github.com/lukemakhanu/juno_stream/services/subscription/domain/subscription"
)

// StripeWebhookHandler processes Stripe lifecycle events and updates subscriptions.
type StripeWebhookHandler struct {
	webhookSecret string
	activateSub   *command.ActivateSubscriptionHandler
	subscriptions subscription.Repository
	defaultPlanID string
}

func NewStripeWebhookHandler(
	webhookSecret string,
	activateSub   *command.ActivateSubscriptionHandler,
	subscriptions subscription.Repository,
	defaultPlanID string,
) *StripeWebhookHandler {
	return &StripeWebhookHandler{
		webhookSecret: webhookSecret,
		activateSub:   activateSub,
		subscriptions: subscriptions,
		defaultPlanID: defaultPlanID,
	}
}

func (h *StripeWebhookHandler) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	const maxBodyBytes = int64(65536)
	r.Body = http.MaxBytesReader(w, r.Body, maxBodyBytes)

	payload, err := io.ReadAll(r.Body)
	if err != nil {
		http.Error(w, "read error", http.StatusServiceUnavailable)
		return
	}

	event, err := webhook.ConstructEvent(payload, r.Header.Get("Stripe-Signature"), h.webhookSecret)
	if err != nil {
		http.Error(w, "invalid signature", http.StatusBadRequest)
		return
	}

	if err := h.dispatch(r.Context(), event); err != nil {
		log.Printf("webhook dispatch [%s]: %v", event.Type, err)
	}

	// Always return 200 — returning non-2xx causes Stripe to retry the event.
	w.WriteHeader(http.StatusOK)
}

func (h *StripeWebhookHandler) dispatch(ctx context.Context, event stripelib.Event) error {
	switch event.Type {

	// Fired when checkout is completed; marks subscription as active for the first time.
	case "customer.subscription.created":
		var sub stripelib.Subscription
		if err := json.Unmarshal(event.Data.Raw, &sub); err != nil {
			return err
		}
		return h.handleSubscriptionCreated(ctx, &sub)

	// Fired on renewal or status change (e.g. past_due → active after retry).
	case "customer.subscription.updated", "invoice.payment_succeeded":
		var sub stripelib.Subscription
		if err := json.Unmarshal(event.Data.Raw, &sub); err != nil {
			return err
		}
		return h.handleSubscriptionUpdated(ctx, &sub)

	// Fired when subscription is cancelled/expired.
	case "customer.subscription.deleted":
		var sub stripelib.Subscription
		if err := json.Unmarshal(event.Data.Raw, &sub); err != nil {
			return err
		}
		return h.handleSubscriptionDeleted(ctx, &sub)

	// Fired when a payment fails; we mark the subscription as past_due.
	case "invoice.payment_failed":
		var inv stripelib.Invoice
		if err := json.Unmarshal(event.Data.Raw, &inv); err != nil {
			return err
		}
		return h.handlePaymentFailed(ctx, &inv)
	}

	return nil
}

func (h *StripeWebhookHandler) handleSubscriptionCreated(ctx context.Context, sub *stripelib.Subscription) error {
	accountID := sub.Metadata["account_id"]
	if accountID == "" {
		log.Printf("webhook: subscription %s has no account_id metadata", sub.ID)
		return nil
	}

	return h.activateSub.Handle(ctx, command.ActivateSubscriptionCommand{
		AccountID:        accountID,
		PlanID:           h.defaultPlanID,
		StripeSubID:      sub.ID,
		StripeCustomerID: sub.Customer.ID,
		PeriodStart:      time.Unix(sub.CurrentPeriodStart, 0).UTC(),
		PeriodEnd:        time.Unix(sub.CurrentPeriodEnd, 0).UTC(),
	})
}

func (h *StripeWebhookHandler) handleSubscriptionUpdated(ctx context.Context, sub *stripelib.Subscription) error {
	existing, err := h.subscriptions.FindByStripeSubID(ctx, sub.ID)
	if err != nil {
		return err
	}
	existing.MarkActive(
		time.Unix(sub.CurrentPeriodStart, 0).UTC(),
		time.Unix(sub.CurrentPeriodEnd, 0).UTC(),
	)
	return h.subscriptions.Update(ctx, existing)
}

func (h *StripeWebhookHandler) handleSubscriptionDeleted(ctx context.Context, sub *stripelib.Subscription) error {
	existing, err := h.subscriptions.FindByStripeSubID(ctx, sub.ID)
	if err != nil {
		return err
	}
	existing.Cancel()
	return h.subscriptions.Update(ctx, existing)
}

func (h *StripeWebhookHandler) handlePaymentFailed(ctx context.Context, inv *stripelib.Invoice) error {
	if inv.Subscription == nil {
		return nil
	}
	existing, err := h.subscriptions.FindByStripeSubID(ctx, inv.Subscription.ID)
	if err != nil {
		return err
	}
	existing.MarkPastDue()
	return h.subscriptions.Update(ctx, existing)
}
