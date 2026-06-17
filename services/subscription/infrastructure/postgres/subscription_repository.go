package postgres

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/lukemakhanu/juno_stream/services/subscription/domain/subscription"
)

type SubscriptionRepository struct {
	pool *pgxpool.Pool
}

func NewSubscriptionRepository(pool *pgxpool.Pool) *SubscriptionRepository {
	return &SubscriptionRepository{pool: pool}
}

const insertSubscription = `
INSERT INTO subscriptions
  (id, account_id, plan_id, stripe_subscription_id, stripe_customer_id, payment_provider,
   status, current_period_start, current_period_end, cancel_at_period_end, created_at, updated_at)
VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`

func (r *SubscriptionRepository) Save(ctx context.Context, s *subscription.Subscription) error {
	_, err := r.pool.Exec(ctx, insertSubscription,
		s.ID().String(),
		s.AccountID(),
		s.PlanID().String(),
		s.StripeSubID(),
		s.StripeCustomerID(),
		string(s.PaymentProvider()),
		string(s.Status()),
		s.CurrentPeriodStart(),
		s.CurrentPeriodEnd(),
		s.CancelAtPeriodEnd(),
		s.CreatedAt(),
		s.UpdatedAt(),
	)
	return err
}

const updateSubscription = `
UPDATE subscriptions
SET status=$1, current_period_start=$2, current_period_end=$3,
    cancel_at_period_end=$4, updated_at=$5
WHERE id=$6`

func (r *SubscriptionRepository) Update(ctx context.Context, s *subscription.Subscription) error {
	_, err := r.pool.Exec(ctx, updateSubscription,
		string(s.Status()),
		s.CurrentPeriodStart(),
		s.CurrentPeriodEnd(),
		s.CancelAtPeriodEnd(),
		s.UpdatedAt(),
		s.ID().String(),
	)
	return err
}

const selectSubByID = `
SELECT id, account_id, plan_id, stripe_subscription_id, stripe_customer_id, payment_provider,
       status, current_period_start, current_period_end, cancel_at_period_end, created_at, updated_at
FROM subscriptions WHERE id=$1`

func (r *SubscriptionRepository) FindByID(ctx context.Context, id subscription.SubscriptionID) (*subscription.Subscription, error) {
	return r.scanSubscription(r.pool.QueryRow(ctx, selectSubByID, id.String()))
}

const selectSubByAccount = `
SELECT id, account_id, plan_id, stripe_subscription_id, stripe_customer_id, payment_provider,
       status, current_period_start, current_period_end, cancel_at_period_end, created_at, updated_at
FROM subscriptions WHERE account_id=$1 ORDER BY created_at DESC LIMIT 1`

func (r *SubscriptionRepository) FindByAccountID(ctx context.Context, accountID string) (*subscription.Subscription, error) {
	return r.scanSubscription(r.pool.QueryRow(ctx, selectSubByAccount, accountID))
}

const selectSubByStripeID = `
SELECT id, account_id, plan_id, stripe_subscription_id, stripe_customer_id, payment_provider,
       status, current_period_start, current_period_end, cancel_at_period_end, created_at, updated_at
FROM subscriptions WHERE stripe_subscription_id=$1`

func (r *SubscriptionRepository) FindByStripeSubID(ctx context.Context, stripeSubID string) (*subscription.Subscription, error) {
	return r.scanSubscription(r.pool.QueryRow(ctx, selectSubByStripeID, stripeSubID))
}

func (r *SubscriptionRepository) scanSubscription(row pgx.Row) (*subscription.Subscription, error) {
	var (
		idStr, accountID, planID, stripeSubID, stripeCustomerID, provider, statusStr string
		periodStart, periodEnd, createdAt, updatedAt                                   time.Time
		cancelAtPeriodEnd                                                               bool
	)
	err := row.Scan(
		&idStr, &accountID, &planID, &stripeSubID, &stripeCustomerID, &provider,
		&statusStr, &periodStart, &periodEnd, &cancelAtPeriodEnd, &createdAt, &updatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, subscription.ErrNotFound
		}
		return nil, err
	}

	return subscription.Reconstitute(
		subscription.SubscriptionID(idStr),
		accountID,
		subscription.PlanID(planID),
		stripeSubID, stripeCustomerID,
		subscription.PaymentProvider(provider),
		subscription.Status(statusStr),
		periodStart, periodEnd,
		cancelAtPeriodEnd,
		createdAt, updatedAt,
	), nil
}

// ── Plan repository ────────────────────────────────────────────────────────────

type PlanRepository struct {
	pool *pgxpool.Pool
}

func NewPlanRepository(pool *pgxpool.Pool) *PlanRepository {
	return &PlanRepository{pool: pool}
}

const selectPlanByID = `
SELECT id, name, description, price_kes, stripe_price_id, billing_interval, max_seats
FROM plans WHERE id=$1 AND is_active=true`

func (r *PlanRepository) FindByID(ctx context.Context, id subscription.PlanID) (*subscription.Plan, error) {
	row := r.pool.QueryRow(ctx, selectPlanByID, id.String())
	return r.scanPlan(row)
}

const selectActivePlans = `
SELECT id, name, description, price_kes, stripe_price_id, billing_interval, max_seats
FROM plans WHERE is_active=true ORDER BY price_kes`

func (r *PlanRepository) ListActive(ctx context.Context) ([]subscription.Plan, error) {
	rows, err := r.pool.Query(ctx, selectActivePlans)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var plans []subscription.Plan
	for rows.Next() {
		p, err := r.scanPlan(rows)
		if err != nil {
			return nil, err
		}
		plans = append(plans, *p)
	}
	return plans, rows.Err()
}

// AdminPlanRow is a full plan record for admin use, including inactive plans.
type AdminPlanRow struct {
	ID               string
	Name             string
	Description      string
	PriceKES         int64
	BillingInterval  string
	IntervalMonths   int
	MaxSeats         int
	IsActive         bool
}

func (r *PlanRepository) AdminListAll(ctx context.Context) ([]AdminPlanRow, error) {
	rows, err := r.pool.Query(ctx,
		`SELECT id, name, description, price_kes, billing_interval, interval_months, max_seats, is_active
		 FROM plans ORDER BY price_kes ASC`)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []AdminPlanRow
	for rows.Next() {
		var p AdminPlanRow
		if err := rows.Scan(&p.ID, &p.Name, &p.Description, &p.PriceKES, &p.BillingInterval, &p.IntervalMonths, &p.MaxSeats, &p.IsActive); err != nil {
			return nil, err
		}
		out = append(out, p)
	}
	if out == nil {
		out = []AdminPlanRow{}
	}
	return out, rows.Err()
}

func (r *PlanRepository) AdminUpdate(ctx context.Context, id, name, description string, priceKES int64, maxSeats int, isActive bool) error {
	_, err := r.pool.Exec(ctx,
		`UPDATE plans SET name=$2, description=$3, price_kes=$4, max_seats=$5, is_active=$6 WHERE id=$1`,
		id, name, description, priceKES, maxSeats, isActive,
	)
	return err
}

func (r *PlanRepository) scanPlan(row pgx.Row) (*subscription.Plan, error) {
	var idStr, name, description, stripePriceID, billingInterval string
	var priceKES int64
	var maxSeats int
	if err := row.Scan(&idStr, &name, &description, &priceKES, &stripePriceID, &billingInterval, &maxSeats); err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, errors.New("plan not found")
		}
		return nil, err
	}
	p, err := subscription.NewPlan(idStr, name, description, priceKES, stripePriceID, subscription.BillingInterval(billingInterval), maxSeats)
	if err != nil {
		return nil, err
	}
	return &p, nil
}
