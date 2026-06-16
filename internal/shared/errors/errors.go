package errors

import "errors"

// ── Sentinel error types ───────────────────────────────────────────────────────

type NotFoundError struct{ Msg string }
type ConflictError struct{ Msg string }
type ValidationError struct{ Msg string }
type UnauthorizedError struct{ Msg string }

func (e *NotFoundError) Error() string    { return e.Msg }
func (e *ConflictError) Error() string    { return e.Msg }
func (e *ValidationError) Error() string  { return e.Msg }
func (e *UnauthorizedError) Error() string { return e.Msg }

// ── Constructors ───────────────────────────────────────────────────────────────

func NotFound(msg string) error    { return &NotFoundError{Msg: msg} }
func Conflict(msg string) error    { return &ConflictError{Msg: msg} }
func Validation(msg string) error  { return &ValidationError{Msg: msg} }
func Unauthorized(msg string) error { return &UnauthorizedError{Msg: msg} }

// ── Type checkers ─────────────────────────────────────────────────────────────

func IsNotFound(err error) bool {
	var e *NotFoundError
	return errors.As(err, &e)
}

func IsConflict(err error) bool {
	var e *ConflictError
	return errors.As(err, &e)
}

func IsValidation(err error) bool {
	var e *ValidationError
	return errors.As(err, &e)
}

func IsUnauthorized(err error) bool {
	var e *UnauthorizedError
	return errors.As(err, &e)
}
