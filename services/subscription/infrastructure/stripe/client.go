package stripe

import (
	"context"
	"fmt"

	"github.com/stripe/stripe-go/v79"
	"github.com/stripe/stripe-go/v79/checkout/session"
	"github.com/stripe/stripe-go/v79/customer"
	"github.com/stripe/stripe-go/v79/subscription"
)

// Client wraps the Stripe SDK and implements the ports defined in the application layer.
type Client struct {
	secretKey string
}

func NewClient(secretKey string) *Client {
	stripe.Key = secretKey
	return &Client{secretKey: secretKey}
}

// CreateCheckoutSession creates a Stripe Checkout session and returns the hosted URL.
func (c *Client) CreateCheckoutSession(_ context.Context, accountID, stripePriceID, successURL, cancelURL string) (string, error) {
	params := &stripe.CheckoutSessionParams{
		Mode: stripe.String(string(stripe.CheckoutSessionModeSubscription)),
		LineItems: []*stripe.CheckoutSessionLineItemParams{
			{
				Price:    stripe.String(stripePriceID),
				Quantity: stripe.Int64(1),
			},
		},
		SuccessURL:  stripe.String(successURL + "?session_id={CHECKOUT_SESSION_ID}"),
		CancelURL:   stripe.String(cancelURL),
		ClientReferenceID: stripe.String(accountID),
	}

	sess, err := session.New(params)
	if err != nil {
		return "", fmt.Errorf("stripe checkout: %w", err)
	}

	return sess.URL, nil
}

// CancelAtPeriodEnd schedules a subscription to cancel when the current billing period ends.
func (c *Client) CancelAtPeriodEnd(_ context.Context, stripeSubID string) error {
	params := &stripe.SubscriptionParams{
		CancelAtPeriodEnd: stripe.Bool(true),
	}
	_, err := subscription.Update(stripeSubID, params)
	if err != nil {
		return fmt.Errorf("stripe cancel: %w", err)
	}
	return nil
}

// CreateCustomer creates a Stripe Customer record for the account owner's email.
func (c *Client) CreateCustomer(_ context.Context, email, name, accountID string) (string, error) {
	params := &stripe.CustomerParams{
		Email: stripe.String(email),
		Name:  stripe.String(name),
		Metadata: map[string]string{
			"account_id": accountID,
		},
	}
	cust, err := customer.New(params)
	if err != nil {
		return "", fmt.Errorf("stripe customer: %w", err)
	}
	return cust.ID, nil
}
