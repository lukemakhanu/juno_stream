package account

import (
	"time"

	"github.com/google/uuid"
	"github.com/lukemakhanu/juno_stream/internal/shared/domain"
)

const maxSeats = 4 // 1 owner + 3 family members

// AccountID uniquely identifies an Account.
type AccountID string

func NewAccountID() AccountID   { return AccountID(uuid.New().String()) }
func (a AccountID) String() string { return string(a) }

// AccountStatus reflects whether the account is usable.
type AccountStatus string

const (
	StatusActive    AccountStatus = "active"
	StatusSuspended AccountStatus = "suspended"
	StatusClosed    AccountStatus = "closed"
)

// Account is the aggregate root for the subscription bounded context.
// It owns the set of seats (owner + up to 3 family members).
type Account struct {
	id        AccountID
	ownerID   string // references identity.UserID
	seats     []Seat
	status    AccountStatus
	createdAt time.Time
	updatedAt time.Time
	events    []domain.DomainEvent
}

// Open creates a new Account for the given owner.
func Open(ownerUserID string) (*Account, error) {
	if ownerUserID == "" {
		return nil, ErrNotFound
	}
	now := time.Now().UTC()
	a := &Account{
		id:        NewAccountID(),
		ownerID:   ownerUserID,
		seats:     []Seat{newOwnerSeat(ownerUserID)},
		status:    StatusActive,
		createdAt: now,
		updatedAt: now,
	}
	a.record(&Created{accountID: a.id.String(), ownerID: ownerUserID, at: now})
	return a, nil
}

// Reconstitute rebuilds an Account from persisted data.
func Reconstitute(id AccountID, ownerID string, seats []Seat, status AccountStatus, createdAt, updatedAt time.Time) *Account {
	return &Account{
		id:        id,
		ownerID:   ownerID,
		seats:     seats,
		status:    status,
		createdAt: createdAt,
		updatedAt: updatedAt,
	}
}

// AddMember grants a family member seat.
func (a *Account) AddMember(userID string) error {
	if len(a.seats) >= maxSeats {
		return ErrSeatLimitReached
	}
	for _, s := range a.seats {
		if s.UserID() == userID {
			return ErrAlreadyMember
		}
	}
	a.seats = append(a.seats, newMemberSeat(userID))
	a.updatedAt = time.Now().UTC()
	a.record(&MemberAdded{accountID: a.id.String(), userID: userID, at: a.updatedAt})
	return nil
}

// RemoveMember revokes a family member seat. The owner cannot be removed.
func (a *Account) RemoveMember(userID string) error {
	if userID == a.ownerID {
		return ErrOwnerCannotLeave
	}
	for i, s := range a.seats {
		if s.UserID() == userID {
			a.seats = append(a.seats[:i], a.seats[i+1:]...)
			a.updatedAt = time.Now().UTC()
			a.record(&MemberRemoved{accountID: a.id.String(), userID: userID, at: a.updatedAt})
			return nil
		}
	}
	return ErrMemberNotFound
}

// HasAccess returns true if the given userID holds any seat in this Account.
func (a *Account) HasAccess(userID string) bool {
	for _, s := range a.seats {
		if s.UserID() == userID {
			return true
		}
	}
	return false
}

func (a *Account) SeatCount() int          { return len(a.seats) }
func (a *Account) AvailableSeats() int      { return maxSeats - len(a.seats) }
func (a *Account) ID() AccountID            { return a.id }
func (a *Account) OwnerID() string          { return a.ownerID }
func (a *Account) Seats() []Seat            { return a.seats }
func (a *Account) Status() AccountStatus    { return a.status }
func (a *Account) CreatedAt() time.Time     { return a.createdAt }
func (a *Account) UpdatedAt() time.Time     { return a.updatedAt }
func (a *Account) IsActive() bool           { return a.status == StatusActive }

func (a *Account) Events() []domain.DomainEvent { return a.events }
func (a *Account) ClearEvents()                 { a.events = nil }

func (a *Account) record(e domain.DomainEvent) {
	a.events = append(a.events, e)
}

// ReconstituteSeat is exported so the repository can rebuild seats.
func ReconstituteSeat(userID string, role SeatRole, addedAt time.Time) Seat {
	return reconstituteSeat(userID, role, addedAt)
}
