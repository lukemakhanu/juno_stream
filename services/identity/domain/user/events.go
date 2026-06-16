package user

import "time"

// Registered is raised when a new user account is successfully created.
type Registered struct {
	userID    UserID
	email     string
	firstName string
	lastName  string
	at        time.Time
}

func (e *Registered) EventName() string     { return "identity.user.registered" }
func (e *Registered) OccurredAt() time.Time { return e.at }
func (e *Registered) UserID() UserID        { return e.userID }
func (e *Registered) Email() string         { return e.email }
func (e *Registered) FirstName() string     { return e.firstName }
func (e *Registered) LastName() string      { return e.lastName }
