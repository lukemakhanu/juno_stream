package config

import (
	"errors"
	"os"
	"strconv"
	"strings"
	"time"
)

type Config struct {
	HTTPPort         string
	DBUrl            string
	AdminKey         string
	JWTSecret        string
	HTTPReadTimeout  time.Duration
	HTTPWriteTimeout time.Duration

	// SMTP email notifications — all optional; leave blank to skip
	SMTPHost     string
	SMTPPort     string
	SMTPUser     string
	SMTPPassword string
	SMTPFrom     string
	NotifyEmails []string // comma-separated list in CONTENT_NOTIFY_EMAILS

	IdentityAddr string // base URL of the identity service, e.g. http://localhost:8083
}

func Load() (*Config, error) {
	port := os.Getenv("CONTENT_HTTP_PORT")
	if port == "" {
		port = "8082"
	}

	dbURL := os.Getenv("CONTENT_DB_URL")
	if dbURL == "" {
		return nil, errors.New("CONTENT_DB_URL is required")
	}

	readTimeout := parseDuration(os.Getenv("CONTENT_HTTP_READ_TIMEOUT"), 10*time.Second)
	writeTimeout := parseDuration(os.Getenv("CONTENT_HTTP_WRITE_TIMEOUT"), 30*time.Second)

	var notifyEmails []string
	if raw := os.Getenv("CONTENT_NOTIFY_EMAILS"); raw != "" {
		for _, e := range strings.Split(raw, ",") {
			if trimmed := strings.TrimSpace(e); trimmed != "" {
				notifyEmails = append(notifyEmails, trimmed)
			}
		}
	}

	return &Config{
		HTTPPort:         port,
		DBUrl:            dbURL,
		AdminKey:         os.Getenv("CONTENT_ADMIN_KEY"),
		JWTSecret:        os.Getenv("IDENTITY_JWT_SECRET"),
		HTTPReadTimeout:  readTimeout,
		HTTPWriteTimeout: writeTimeout,
		SMTPHost:         os.Getenv("SMTP_HOST"),
		SMTPPort:         getenv("SMTP_PORT", "587"),
		SMTPUser:         os.Getenv("SMTP_USER"),
		SMTPPassword:     os.Getenv("SMTP_PASSWORD"),
		SMTPFrom:         getenv("SMTP_FROM", "JUNO Stage <no-reply@junostage.com>"),
		NotifyEmails:     notifyEmails,
		IdentityAddr:     getenv("IDENTITY_HTTP_ADDR", "http://localhost:8083"),
	}, nil
}

func getenv(key, fallback string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return fallback
}

func parseDuration(s string, def time.Duration) time.Duration {
	if s == "" {
		return def
	}
	secs, err := strconv.Atoi(s)
	if err != nil {
		return def
	}
	return time.Duration(secs) * time.Second
}
