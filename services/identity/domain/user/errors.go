package user

import "errors"

var (
	ErrInvalidUserID      = errors.New("invalid user ID format")
	ErrInvalidEmail       = errors.New("invalid email address")
	ErrPasswordTooShort   = errors.New("password must be at least 8 characters")
	ErrInvalidCredentials = errors.New("invalid credentials")
	ErrUserNotActive      = errors.New("user account is not active")
	ErrInvalidName        = errors.New("first name and last name are required")
	ErrNotFound           = errors.New("user not found")
	ErrEmailAlreadyExists = errors.New("email address is already registered")
)
