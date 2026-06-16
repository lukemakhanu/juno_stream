package config

import (
	"errors"
	"os"
)

type Config struct {
	HTTPPort            string
	DatabaseURL         string
	IdentityGRPCAddr    string

	// Stripe (optional — leave empty to use M-Pesa only)
	StripeSecretKey     string
	StripeWebhookSecret string

	// M-Pesa Daraja
	MpesaConsumerKey       string
	MpesaConsumerSecret    string
	MpesaBusinessShortCode string
	MpesaPasskey           string
	MpesaCallbackURL       string
	MpesaEnv               string // "sandbox" or "production"

	DefaultPlanID string
}

func Load() (*Config, error) {
	dbURL := os.Getenv("SUBSCRIPTION_DB_URL")
	if dbURL == "" {
		return nil, errors.New("SUBSCRIPTION_DB_URL is required")
	}

	// M-Pesa credentials are optional; routes are disabled when they are absent.
	mpesaKey := os.Getenv("MPESA_CONSUMER_KEY")
	mpesaSecret := os.Getenv("MPESA_CONSUMER_SECRET")
	mpesaShortCode := os.Getenv("MPESA_BUSINESS_SHORT_CODE")
	mpesaPasskey := os.Getenv("MPESA_PASSKEY")
	mpesaCallbackURL := os.Getenv("MPESA_CALLBACK_URL")

	return &Config{
		HTTPPort:         getenv("SUBSCRIPTION_HTTP_PORT", "8081"),
		DatabaseURL:      dbURL,
		IdentityGRPCAddr: getenv("SUBSCRIPTION_IDENTITY_GRPC_ADDR", "localhost:50051"),

		StripeSecretKey:     os.Getenv("STRIPE_SECRET_KEY"),
		StripeWebhookSecret: os.Getenv("STRIPE_WEBHOOK_SECRET"),

		MpesaConsumerKey:       mpesaKey,
		MpesaConsumerSecret:    mpesaSecret,
		MpesaBusinessShortCode: mpesaShortCode,
		MpesaPasskey:           mpesaPasskey,
		MpesaCallbackURL:       mpesaCallbackURL,
		MpesaEnv:               getenv("MPESA_ENV", "sandbox"),

		DefaultPlanID: getenv("DEFAULT_PLAN_ID", "plan_monthly"),
	}, nil
}

func getenv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}
