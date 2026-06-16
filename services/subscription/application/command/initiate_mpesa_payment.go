package command

import (
	"context"
	"fmt"

	"github.com/lukemakhanu/juno_stream/services/subscription/domain/account"
	"github.com/lukemakhanu/juno_stream/services/subscription/domain/payment"
	"github.com/lukemakhanu/juno_stream/services/subscription/domain/subscription"
)

// MpesaSTKPort is the port for initiating an M-Pesa STK push.
// Implemented by infrastructure/mpesa.Client.
type MpesaSTKPort interface {
	InitiateSTKPush(phone string, amountKES int64, accountRef, description string) (merchantRequestID, checkoutRequestID, customerMessage string, err error)
}

type InitiateMpesaPaymentCommand struct {
	AccountID   string
	PlanID      string
	PhoneNumber string
}

type InitiateMpesaPaymentResult struct {
	PaymentID       string
	CustomerMessage string // shown to user: "Enter M-Pesa PIN to complete payment"
}

type InitiateMpesaPaymentHandler struct {
	accounts account.Repository
	plans    subscription.PlanRepository
	payments payment.Repository
	mpesa    MpesaSTKPort
}

func NewInitiateMpesaPaymentHandler(
	accounts account.Repository,
	plans    subscription.PlanRepository,
	payments payment.Repository,
	mpesa    MpesaSTKPort,
) *InitiateMpesaPaymentHandler {
	return &InitiateMpesaPaymentHandler{
		accounts: accounts,
		plans:    plans,
		payments: payments,
		mpesa:    mpesa,
	}
}

func (h *InitiateMpesaPaymentHandler) Handle(ctx context.Context, cmd InitiateMpesaPaymentCommand) (*InitiateMpesaPaymentResult, error) {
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

	desc := fmt.Sprintf("JunoStream %s subscription", plan.Name())
	merchantID, checkoutID, msg, err := h.mpesa.InitiateSTKPush(
		cmd.PhoneNumber,
		plan.PriceKES(),
		"JunoStream",
		desc,
	)
	if err != nil {
		return nil, err
	}

	pmt := payment.Initiate(cmd.AccountID, cmd.PlanID, cmd.PhoneNumber, plan.PriceKES(), merchantID, checkoutID)
	if err := h.payments.Save(ctx, pmt); err != nil {
		return nil, err
	}

	return &InitiateMpesaPaymentResult{
		PaymentID:       pmt.ID().String(),
		CustomerMessage: msg,
	}, nil
}
