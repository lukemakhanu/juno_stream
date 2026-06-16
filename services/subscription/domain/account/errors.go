package account

import "errors"

var (
	ErrNotFound        = errors.New("account not found")
	ErrAlreadyExists   = errors.New("account already exists for this user")
	ErrSeatLimitReached = errors.New("account has reached the maximum number of seats")
	ErrMemberNotFound  = errors.New("member not found in this account")
	ErrOwnerCannotLeave = errors.New("the account owner cannot be removed as a member")
	ErrAlreadyMember   = errors.New("user is already a member of this account")
)
