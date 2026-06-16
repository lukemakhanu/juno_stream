package subscription

import "context"

// Repository defines persistence operations for Subscription and Plan.
type Repository interface {
	Save(ctx context.Context, s *Subscription) error
	Update(ctx context.Context, s *Subscription) error
	FindByID(ctx context.Context, id SubscriptionID) (*Subscription, error)
	FindByAccountID(ctx context.Context, accountID string) (*Subscription, error)
	FindByStripeSubID(ctx context.Context, stripeSubID string) (*Subscription, error)
}

// PlanRepository provides read access to the plan catalogue.
type PlanRepository interface {
	FindByID(ctx context.Context, id PlanID) (*Plan, error)
	ListActive(ctx context.Context) ([]Plan, error)
}
