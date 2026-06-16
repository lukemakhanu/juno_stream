package user

import (
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/lukemakhanu/juno_stream/internal/shared/domain"
)

// UserID is the identity service's user identifier.
type UserID string

func NewUserID() UserID {
	return UserID(uuid.New().String())
}

func UserIDFrom(s string) (UserID, error) {
	if _, err := uuid.Parse(s); err != nil {
		return "", ErrInvalidUserID
	}
	return UserID(s), nil
}

func (u UserID) String() string { return string(u) }

// Status values for a user account.
type Status string

const (
	StatusActive    Status = "active"
	StatusSuspended Status = "suspended"
	StatusDeleted   Status = "deleted"
)

// User is the aggregate root for the identity bounded context.
type User struct {
	id        UserID
	email     Email
	password  Password
	firstName string
	lastName  string
	status    Status
	createdAt time.Time
	updatedAt time.Time
	events    []domain.DomainEvent
}

// Register creates a new User and raises the Registered event.
func Register(firstName, lastName, rawEmail, rawPassword string) (*User, error) {
	firstName = strings.TrimSpace(firstName)
	lastName = strings.TrimSpace(lastName)
	if firstName == "" || lastName == "" {
		return nil, ErrInvalidName
	}

	email, err := NewEmail(rawEmail)
	if err != nil {
		return nil, err
	}

	password, err := NewPassword(rawPassword)
	if err != nil {
		return nil, err
	}

	now := time.Now().UTC()
	u := &User{
		id:        NewUserID(),
		email:     email,
		password:  password,
		firstName: firstName,
		lastName:  lastName,
		status:    StatusActive,
		createdAt: now,
		updatedAt: now,
	}

	u.record(&Registered{
		userID:    u.id,
		email:     email.String(),
		firstName: firstName,
		lastName:  lastName,
		at:        now,
	})

	return u, nil
}

// Reconstitute rebuilds a User from persisted data; does not raise events.
func Reconstitute(
	id UserID,
	email Email,
	password Password,
	firstName, lastName string,
	status Status,
	createdAt, updatedAt time.Time,
) *User {
	return &User{
		id:        id,
		email:     email,
		password:  password,
		firstName: firstName,
		lastName:  lastName,
		status:    status,
		createdAt: createdAt,
		updatedAt: updatedAt,
	}
}

// Authenticate returns nil if the raw password matches and the account is active.
func (u *User) Authenticate(rawPassword string) error {
	if u.status != StatusActive {
		return ErrUserNotActive
	}
	return u.password.Compare(rawPassword)
}

func (u *User) Suspend() {
	u.status = StatusSuspended
	u.updatedAt = time.Now().UTC()
}

func (u *User) UpdateName(firstName, lastName string) error {
	firstName = strings.TrimSpace(firstName)
	lastName = strings.TrimSpace(lastName)
	if firstName == "" || lastName == "" {
		return ErrInvalidName
	}
	u.firstName = firstName
	u.lastName = lastName
	u.updatedAt = time.Now().UTC()
	return nil
}

func (u *User) ChangePassword(rawPassword string) error {
	p, err := NewPassword(rawPassword)
	if err != nil {
		return err
	}
	u.password = p
	u.updatedAt = time.Now().UTC()
	return nil
}

// ── Getters ───────────────────────────────────────────────────────────────────

func (u *User) ID() UserID           { return u.id }
func (u *User) Email() Email         { return u.email }
func (u *User) FirstName() string    { return u.firstName }
func (u *User) LastName() string     { return u.lastName }
func (u *User) FullName() string     { return u.firstName + " " + u.lastName }
func (u *User) Status() Status       { return u.status }
func (u *User) PasswordHash() string { return u.password.Hash() }
func (u *User) CreatedAt() time.Time { return u.createdAt }
func (u *User) UpdatedAt() time.Time { return u.updatedAt }

// ── Event recording ───────────────────────────────────────────────────────────

func (u *User) Events() []domain.DomainEvent { return u.events }
func (u *User) ClearEvents()                 { u.events = nil }

func (u *User) record(e domain.DomainEvent) {
	u.events = append(u.events, e)
}
