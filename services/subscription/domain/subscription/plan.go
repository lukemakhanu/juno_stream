package subscription

import "errors"

// PlanID identifies a subscription plan.
type PlanID string

func (p PlanID) String() string { return string(p) }

// BillingInterval describes how often the plan renews.
type BillingInterval string

const (
	BillingMonthly    BillingInterval = "monthly"
	BillingQuarterly  BillingInterval = "quarterly"
	BillingHalfYearly BillingInterval = "half_yearly"
	BillingYearly     BillingInterval = "yearly"
)

// intervalMonthsMap maps each interval to the number of calendar months it spans.
var intervalMonthsMap = map[BillingInterval]int{
	BillingMonthly:    1,
	BillingQuarterly:  3,
	BillingHalfYearly: 6,
	BillingYearly:     12,
}

// Plan is a value object describing a pricing tier.
// Plans are seeded data; they do not change at runtime.
type Plan struct {
	id              PlanID
	name            string
	description     string
	priceKES        int64           // price in Kenyan Shillings
	stripePriceID   string          // Stripe Price ID (may be empty for M-Pesa-only plans)
	billingInterval BillingInterval
	maxSeats        int
}

func NewPlan(id, name, description string, priceKES int64, stripePriceID string, interval BillingInterval, maxSeats int) (Plan, error) {
	if id == "" || name == "" {
		return Plan{}, errors.New("plan: id and name are required")
	}
	if priceKES <= 0 {
		return Plan{}, errors.New("plan: price must be positive")
	}
	if maxSeats <= 0 {
		return Plan{}, errors.New("plan: maxSeats must be positive")
	}
	if _, ok := intervalMonthsMap[interval]; !ok {
		return Plan{}, errors.New("plan: unknown billing interval")
	}
	return Plan{
		id:              PlanID(id),
		name:            name,
		description:     description,
		priceKES:        priceKES,
		stripePriceID:   stripePriceID,
		billingInterval: interval,
		maxSeats:        maxSeats,
	}, nil
}

func (p Plan) ID() PlanID                  { return p.id }
func (p Plan) Name() string                { return p.name }
func (p Plan) Description() string         { return p.description }
func (p Plan) PriceKES() int64             { return p.priceKES }
func (p Plan) StripePriceID() string       { return p.stripePriceID }
func (p Plan) BillingInterval() BillingInterval { return p.billingInterval }
func (p Plan) IntervalMonths() int         { return intervalMonthsMap[p.billingInterval] }
func (p Plan) MaxSeats() int               { return p.maxSeats }
