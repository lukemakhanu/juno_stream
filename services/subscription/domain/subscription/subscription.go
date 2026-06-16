package subscription

import (
	"errors"
	"time"

	"github.com/google/uuid"
)

// SubscriptionID uniquely identifies a Subscription.
type SubscriptionID string

func NewSubscriptionID() SubscriptionID   { return SubscriptionID(uuid.New().String()) }
func (s SubscriptionID) String() string   { return string(s) }

// Status mirrors Stripe subscription statuses plus our own cancelled/expired states.
type Status string

const (
	StatusTrialing  Status = "trialing"
	StatusActive    Status = "active"
	StatusPastDue   Status = "past_due"
	StatusCancelled Status = "cancelled"
	StatusExpired   Status = "expired"
)

// PaymentProvider records which gateway processed the last successful payment.
type PaymentProvider string

const (
	ProviderStripe PaymentProvider = "stripe"
	ProviderMpesa  PaymentProvider = "mpesa"
)

// Subscription is an entity that tracks a paying account's billing state.
type Subscription struct {
	id                 SubscriptionID
	accountID          string // references account.AccountID
	planID             PlanID
	stripeSubID        string
	stripeCustomerID   string
	paymentProvider    PaymentProvider
	status             Status
	currentPeriodStart time.Time
	currentPeriodEnd   time.Time
	cancelAtPeriodEnd  bool
	createdAt          time.Time
	updatedAt          time.Time
}

// Activate creates a new active Subscription after a payment is confirmed.
// For Stripe: pass stripeSubID + stripeCustomerID. For M-Pesa: leave those empty.
func Activate(accountID string, plan Plan, provider PaymentProvider, stripeSubID, stripeCustomerID string, periodStart, periodEnd time.Time) *Subscription {
	now := time.Now().UTC()
	return &Subscription{
		id:                 NewSubscriptionID(),
		accountID:          accountID,
		planID:             plan.ID(),
		stripeSubID:        stripeSubID,
		stripeCustomerID:   stripeCustomerID,
		paymentProvider:    provider,
		status:             StatusActive,
		currentPeriodStart: periodStart,
		currentPeriodEnd:   periodEnd,
		cancelAtPeriodEnd:  false,
		createdAt:          now,
		updatedAt:          now,
	}
}

// Reconstitute rebuilds a Subscription from persisted data.
func Reconstitute(
	id SubscriptionID,
	accountID string,
	planID PlanID,
	stripeSubID, stripeCustomerID string,
	provider PaymentProvider,
	status Status,
	periodStart, periodEnd time.Time,
	cancelAtPeriodEnd bool,
	createdAt, updatedAt time.Time,
) *Subscription {
	return &Subscription{
		id:                 id,
		accountID:          accountID,
		planID:             planID,
		stripeSubID:        stripeSubID,
		stripeCustomerID:   stripeCustomerID,
		paymentProvider:    provider,
		status:             status,
		currentPeriodStart: periodStart,
		currentPeriodEnd:   periodEnd,
		cancelAtPeriodEnd:  cancelAtPeriodEnd,
		createdAt:          createdAt,
		updatedAt:          updatedAt,
	}
}

// MarkPastDue transitions the subscription when a payment fails.
func (s *Subscription) MarkPastDue() {
	s.status = StatusPastDue
	s.updatedAt = time.Now().UTC()
}

// MarkActive transitions back to active (e.g. after successful retry payment).
func (s *Subscription) MarkActive(newPeriodStart, newPeriodEnd time.Time) {
	s.status = StatusActive
	s.currentPeriodStart = newPeriodStart
	s.currentPeriodEnd = newPeriodEnd
	s.cancelAtPeriodEnd = false
	s.updatedAt = time.Now().UTC()
}

// ScheduleCancel marks the subscription to cancel at the end of the current period.
func (s *Subscription) ScheduleCancel() error {
	if s.status == StatusCancelled || s.status == StatusExpired {
		return errors.New("subscription is already cancelled")
	}
	s.cancelAtPeriodEnd = true
	s.updatedAt = time.Now().UTC()
	return nil
}

// Cancel immediately cancels the subscription.
func (s *Subscription) Cancel() {
	s.status = StatusCancelled
	s.updatedAt = time.Now().UTC()
}

func (s *Subscription) RenewPeriod(start, end time.Time) {
	s.currentPeriodStart = start
	s.currentPeriodEnd = end
	s.status = StatusActive
	s.cancelAtPeriodEnd = false
	s.updatedAt = time.Now().UTC()
}

func (s *Subscription) IsAccessible() bool {
	return s.status == StatusActive || s.status == StatusTrialing
}

func (s *Subscription) ID() SubscriptionID            { return s.id }
func (s *Subscription) AccountID() string              { return s.accountID }
func (s *Subscription) PlanID() PlanID                 { return s.planID }
func (s *Subscription) StripeSubID() string            { return s.stripeSubID }
func (s *Subscription) StripeCustomerID() string       { return s.stripeCustomerID }
func (s *Subscription) PaymentProvider() PaymentProvider { return s.paymentProvider }
func (s *Subscription) Status() Status                 { return s.status }
func (s *Subscription) CurrentPeriodStart() time.Time  { return s.currentPeriodStart }
func (s *Subscription) CurrentPeriodEnd() time.Time    { return s.currentPeriodEnd }
func (s *Subscription) CancelAtPeriodEnd() bool        { return s.cancelAtPeriodEnd }
func (s *Subscription) CreatedAt() time.Time           { return s.createdAt }
func (s *Subscription) UpdatedAt() time.Time           { return s.updatedAt }

var (
	ErrNotFound        = errors.New("subscription not found")
	ErrAlreadyActive   = errors.New("an active subscription already exists for this account")
)
