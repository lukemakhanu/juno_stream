package postgres

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/lukemakhanu/juno_stream/services/subscription/domain/account"
)

type AccountRepository struct {
	pool *pgxpool.Pool
}

func NewAccountRepository(pool *pgxpool.Pool) *AccountRepository {
	return &AccountRepository{pool: pool}
}

const insertAccount = `
INSERT INTO accounts (id, owner_user_id, status, created_at, updated_at)
VALUES ($1, $2, $3, $4, $5)`

const insertSeat = `
INSERT INTO account_seats (account_id, user_id, role, added_at)
VALUES ($1, $2, $3, $4)`

func (r *AccountRepository) Save(ctx context.Context, a *account.Account) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	_, err = tx.Exec(ctx, insertAccount,
		a.ID().String(),
		a.OwnerID(),
		string(a.Status()),
		a.CreatedAt(),
		a.UpdatedAt(),
	)
	if err != nil {
		return err
	}

	for _, seat := range a.Seats() {
		if _, err := tx.Exec(ctx, insertSeat,
			a.ID().String(),
			seat.UserID(),
			string(seat.Role()),
			seat.AddedAt(),
		); err != nil {
			return err
		}
	}

	return tx.Commit(ctx)
}

const updateAccountStatus = `
UPDATE accounts SET status=$1, updated_at=$2 WHERE id=$3`

const deleteSeatsByAccount = `DELETE FROM account_seats WHERE account_id=$1`

func (r *AccountRepository) Update(ctx context.Context, a *account.Account) error {
	tx, err := r.pool.Begin(ctx)
	if err != nil {
		return err
	}
	defer tx.Rollback(ctx) //nolint:errcheck

	if _, err := tx.Exec(ctx, updateAccountStatus, string(a.Status()), a.UpdatedAt(), a.ID().String()); err != nil {
		return err
	}

	// Simplest strategy: delete + re-insert seats on every update.
	if _, err := tx.Exec(ctx, deleteSeatsByAccount, a.ID().String()); err != nil {
		return err
	}
	for _, seat := range a.Seats() {
		if _, err := tx.Exec(ctx, insertSeat,
			a.ID().String(),
			seat.UserID(),
			string(seat.Role()),
			seat.AddedAt(),
		); err != nil {
			return err
		}
	}

	return tx.Commit(ctx)
}

const selectAccountByID = `
SELECT id, owner_user_id, status, created_at, updated_at FROM accounts WHERE id=$1`

const selectSeatsByAccount = `
SELECT user_id, role, added_at FROM account_seats WHERE account_id=$1`

func (r *AccountRepository) FindByID(ctx context.Context, id account.AccountID) (*account.Account, error) {
	return r.loadAccount(ctx, selectAccountByID, id.String())
}

const selectAccountByOwner = `
SELECT id, owner_user_id, status, created_at, updated_at FROM accounts WHERE owner_user_id=$1`

func (r *AccountRepository) FindByOwnerUserID(ctx context.Context, userID string) (*account.Account, error) {
	return r.loadAccount(ctx, selectAccountByOwner, userID)
}

const existsByOwner = `SELECT EXISTS(SELECT 1 FROM accounts WHERE owner_user_id=$1)`

func (r *AccountRepository) ExistsByOwnerUserID(ctx context.Context, userID string) (bool, error) {
	var exists bool
	err := r.pool.QueryRow(ctx, existsByOwner, userID).Scan(&exists)
	return exists, err
}

func (r *AccountRepository) loadAccount(ctx context.Context, query string, arg interface{}) (*account.Account, error) {
	row := r.pool.QueryRow(ctx, query, arg)

	var (
		idStr, ownerID, statusStr string
		createdAt, updatedAt      time.Time
	)
	err := row.Scan(&idStr, &ownerID, &statusStr, &createdAt, &updatedAt)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, account.ErrNotFound
		}
		return nil, err
	}

	seats, err := r.loadSeats(ctx, idStr)
	if err != nil {
		return nil, err
	}

	return account.Reconstitute(
		account.AccountID(idStr),
		ownerID,
		seats,
		account.AccountStatus(statusStr),
		createdAt, updatedAt,
	), nil
}

func (r *AccountRepository) loadSeats(ctx context.Context, accountID string) ([]account.Seat, error) {
	rows, err := r.pool.Query(ctx, selectSeatsByAccount, accountID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var seats []account.Seat
	for rows.Next() {
		var userID, role string
		var addedAt time.Time
		if err := rows.Scan(&userID, &role, &addedAt); err != nil {
			return nil, err
		}
		seats = append(seats, account.ReconstituteSeat(userID, account.SeatRole(role), addedAt))
	}
	return seats, rows.Err()
}
