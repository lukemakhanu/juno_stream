package account

import "time"

// Created is raised when a new Account is opened.
type Created struct {
	accountID string
	ownerID   string
	at        time.Time
}

func (e *Created) EventName() string     { return "subscription.account.created" }
func (e *Created) OccurredAt() time.Time { return e.at }
func (e *Created) AccountID() string     { return e.accountID }
func (e *Created) OwnerID() string       { return e.ownerID }

// MemberAdded is raised when a family member seat is granted.
type MemberAdded struct {
	accountID string
	userID    string
	at        time.Time
}

func (e *MemberAdded) EventName() string     { return "subscription.account.member_added" }
func (e *MemberAdded) OccurredAt() time.Time { return e.at }
func (e *MemberAdded) AccountID() string     { return e.accountID }
func (e *MemberAdded) UserID() string        { return e.userID }

// MemberRemoved is raised when a family member seat is revoked.
type MemberRemoved struct {
	accountID string
	userID    string
	at        time.Time
}

func (e *MemberRemoved) EventName() string     { return "subscription.account.member_removed" }
func (e *MemberRemoved) OccurredAt() time.Time { return e.at }
func (e *MemberRemoved) AccountID() string     { return e.accountID }
func (e *MemberRemoved) UserID() string        { return e.userID }
