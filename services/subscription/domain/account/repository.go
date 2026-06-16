package account

import "context"

// Repository defines persistence operations for the Account aggregate.
type Repository interface {
	Save(ctx context.Context, a *Account) error
	Update(ctx context.Context, a *Account) error
	FindByID(ctx context.Context, id AccountID) (*Account, error)
	FindByOwnerUserID(ctx context.Context, userID string) (*Account, error)
	ExistsByOwnerUserID(ctx context.Context, userID string) (bool, error)
}
