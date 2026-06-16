package config

import (
	"fmt"
	"os"
	"time"
)

type Config struct {
	GRPCPort          string
	HTTPPort          string
	DatabaseURL       string
	SubscriptionDBUrl string // optional — embeds subscribed claim in JWT
	JWTSecret         string
	JWTAccessTTL      time.Duration
	AdminKey          string

	// SMTP — leave blank to fall back to console logging
	SMTPHost     string
	SMTPPort     string
	SMTPUser     string
	SMTPPassword string
	SMTPFrom     string
}

func Load() (*Config, error) {
	accessTTL, err := parseDuration(getenv("IDENTITY_JWT_ACCESS_TTL", "15m"))
	if err != nil {
		return nil, fmt.Errorf("IDENTITY_JWT_ACCESS_TTL: %w", err)
	}

	secret := os.Getenv("IDENTITY_JWT_SECRET")
	if secret == "" {
		return nil, fmt.Errorf("IDENTITY_JWT_SECRET is required")
	}

	dbURL := os.Getenv("IDENTITY_DB_URL")
	if dbURL == "" {
		return nil, fmt.Errorf("IDENTITY_DB_URL is required")
	}

	return &Config{
		GRPCPort:          getenv("IDENTITY_GRPC_PORT", "50051"),
		HTTPPort:          getenv("IDENTITY_HTTP_PORT", "8083"),
		DatabaseURL:       dbURL,
		SubscriptionDBUrl: os.Getenv("SUBSCRIPTION_DB_URL"),
		JWTSecret:         secret,
		JWTAccessTTL:      accessTTL,

		AdminKey:     getenv("ADMIN_KEY", "juno-admin-dev"),
		SMTPHost:     os.Getenv("SMTP_HOST"),
		SMTPPort:     getenv("SMTP_PORT", "587"),
		SMTPUser:     os.Getenv("SMTP_USER"),
		SMTPPassword: os.Getenv("SMTP_PASSWORD"),
		SMTPFrom:     getenv("SMTP_FROM", "JUNO Stage <no-reply@junostage.com>"),
	}, nil
}

func getenv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func parseDuration(s string) (time.Duration, error) {
	return time.ParseDuration(s)
}
