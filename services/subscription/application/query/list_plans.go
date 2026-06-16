package query

import (
	"context"

	"github.com/lukemakhanu/juno_stream/services/subscription/domain/subscription"
)

type PlanView struct {
	ID             string `json:"id"`
	Name           string `json:"name"`
	Description    string `json:"description"`
	PriceKES       int64  `json:"price_kes"`
	BillingInterval string `json:"billing_interval"`
	IntervalMonths int    `json:"interval_months"`
	MaxSeats       int    `json:"max_seats"`
}

type ListPlansHandler struct {
	plans subscription.PlanRepository
}

func NewListPlansHandler(plans subscription.PlanRepository) *ListPlansHandler {
	return &ListPlansHandler{plans: plans}
}

func (h *ListPlansHandler) Handle(ctx context.Context) ([]PlanView, error) {
	plans, err := h.plans.ListActive(ctx)
	if err != nil {
		return nil, err
	}
	views := make([]PlanView, 0, len(plans))
	for _, p := range plans {
		views = append(views, PlanView{
			ID:              p.ID().String(),
			Name:            p.Name(),
			Description:     p.Description(),
			PriceKES:        p.PriceKES(),
			BillingInterval: string(p.BillingInterval()),
			IntervalMonths:  p.IntervalMonths(),
			MaxSeats:        p.MaxSeats(),
		})
	}
	return views, nil
}
