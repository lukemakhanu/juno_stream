package account

import "time"

// SeatRole distinguishes the account owner from invited family members.
type SeatRole string

const (
	RoleOwner  SeatRole = "owner"
	RoleMember SeatRole = "member"
)

// Seat is a value object representing one occupied slot in an Account.
// Seats are immutable once created; adding/removing is done via Account methods.
type Seat struct {
	userID  string // references identity service UserID
	role    SeatRole
	addedAt time.Time
}

func newOwnerSeat(userID string) Seat {
	return Seat{userID: userID, role: RoleOwner, addedAt: time.Now().UTC()}
}

func newMemberSeat(userID string) Seat {
	return Seat{userID: userID, role: RoleMember, addedAt: time.Now().UTC()}
}

func reconstituteSeat(userID string, role SeatRole, addedAt time.Time) Seat {
	return Seat{userID: userID, role: role, addedAt: addedAt}
}

func (s Seat) UserID() string    { return s.userID }
func (s Seat) Role() SeatRole    { return s.role }
func (s Seat) AddedAt() time.Time { return s.addedAt }
func (s Seat) IsOwner() bool      { return s.role == RoleOwner }
