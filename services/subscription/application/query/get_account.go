package query

import (
	"context"
	"time"

	"github.com/lukemakhanu/juno_stream/services/subscription/domain/account"
	"github.com/lukemakhanu/juno_stream/services/subscription/domain/subscription"
)

type GetAccountQuery struct {
	UserID string // resolves to the account owned by this user
}

type SeatView struct {
	UserID  string
	Role    string
	AddedAt time.Time
}

type AccountView struct {
	AccountID      string
	OwnerUserID    string
	Status         string
	Seats          []SeatView
	AvailableSeats int
	Subscription   *SubscriptionView
}

type SubscriptionView struct {
	SubscriptionID    string
	PlanID            string
	Status            string
	CurrentPeriodEnd  time.Time
	CancelAtPeriodEnd bool
}

type GetAccountHandler struct {
	accounts      account.Repository
	subscriptions subscription.Repository
}

func NewGetAccountHandler(accounts account.Repository, subscriptions subscription.Repository) *GetAccountHandler {
	return &GetAccountHandler{accounts: accounts, subscriptions: subscriptions}
}

func (h *GetAccountHandler) Handle(ctx context.Context, q GetAccountQuery) (*AccountView, error) {
	acc, err := h.accounts.FindByOwnerUserID(ctx, q.UserID)
	if err != nil {
		return nil, err
	}

	view := &AccountView{
		AccountID:      acc.ID().String(),
		OwnerUserID:    acc.OwnerID(),
		Status:         string(acc.Status()),
		AvailableSeats: acc.AvailableSeats(),
	}

	for _, s := range acc.Seats() {
		view.Seats = append(view.Seats, SeatView{
			UserID:  s.UserID(),
			Role:    string(s.Role()),
			AddedAt: s.AddedAt(),
		})
	}

	sub, err := h.subscriptions.FindByAccountID(ctx, acc.ID().String())
	if err == nil {
		view.Subscription = &SubscriptionView{
			SubscriptionID:    sub.ID().String(),
			PlanID:            sub.PlanID().String(),
			Status:            string(sub.Status()),
			CurrentPeriodEnd:  sub.CurrentPeriodEnd(),
			CancelAtPeriodEnd: sub.CancelAtPeriodEnd(),
		}
	}
	// If no subscription found, view.Subscription is nil — account opened but not yet paid.

	return view, nil
}
