package user

import (
	"net/mail"
	"strings"
)

// Email is a validated, lowercase email address value object.
type Email struct {
	value string
}

func NewEmail(raw string) (Email, error) {
	raw = strings.TrimSpace(strings.ToLower(raw))
	if raw == "" {
		return Email{}, ErrInvalidEmail
	}
	if _, err := mail.ParseAddress(raw); err != nil {
		return Email{}, ErrInvalidEmail
	}
	return Email{value: raw}, nil
}

// EmailFromStore reconstitutes an Email from a trusted stored value without re-validating.
func EmailFromStore(stored string) Email {
	return Email{value: stored}
}

func (e Email) String() string { return e.value }
func (e Email) IsZero() bool   { return e.value == "" }
