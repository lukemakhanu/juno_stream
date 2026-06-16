package postgres

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/lukemakhanu/juno_stream/services/identity/domain/user"
)

type UserRepository struct {
	pool *pgxpool.Pool
}

func NewUserRepository(pool *pgxpool.Pool) *UserRepository {
	return &UserRepository{pool: pool}
}

const insertUser = `
INSERT INTO users (id, email, password_hash, first_name, last_name, status, created_at, updated_at)
VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`

func (r *UserRepository) Save(ctx context.Context, u *user.User) error {
	_, err := r.pool.Exec(ctx, insertUser,
		u.ID().String(),
		u.Email().String(),
		u.PasswordHash(),
		u.FirstName(),
		u.LastName(),
		string(u.Status()),
		u.CreatedAt(),
		u.UpdatedAt(),
	)
	return err
}

const updateUser = `
UPDATE users
SET email=$1, password_hash=$2, first_name=$3, last_name=$4, status=$5, updated_at=$6
WHERE id=$7`

func (r *UserRepository) Update(ctx context.Context, u *user.User) error {
	_, err := r.pool.Exec(ctx, updateUser,
		u.Email().String(),
		u.PasswordHash(),
		u.FirstName(),
		u.LastName(),
		string(u.Status()),
		u.UpdatedAt(),
		u.ID().String(),
	)
	return err
}

const selectUserByID = `
SELECT id, email, password_hash, first_name, last_name, status, created_at, updated_at
FROM users WHERE id=$1`

func (r *UserRepository) FindByID(ctx context.Context, id user.UserID) (*user.User, error) {
	row := r.pool.QueryRow(ctx, selectUserByID, id.String())
	return scanUser(row)
}

const selectUserByEmail = `
SELECT id, email, password_hash, first_name, last_name, status, created_at, updated_at
FROM users WHERE email=$1`

func (r *UserRepository) FindByEmail(ctx context.Context, email user.Email) (*user.User, error) {
	row := r.pool.QueryRow(ctx, selectUserByEmail, email.String())
	return scanUser(row)
}

const existsByEmail = `SELECT EXISTS(SELECT 1 FROM users WHERE email=$1)`

func (r *UserRepository) ExistsByEmail(ctx context.Context, email user.Email) (bool, error) {
	var exists bool
	err := r.pool.QueryRow(ctx, existsByEmail, email.String()).Scan(&exists)
	return exists, err
}

const selectAllUsers = `
SELECT id, email, password_hash, first_name, last_name, status, created_at, updated_at
FROM users ORDER BY created_at DESC LIMIT $1 OFFSET $2`

func (r *UserRepository) ListAll(ctx context.Context, limit, offset int) ([]*user.User, error) {
	rows, err := r.pool.Query(ctx, selectAllUsers, limit, offset)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var result []*user.User
	for rows.Next() {
		u, err := scanUser(rows)
		if err != nil {
			return nil, err
		}
		result = append(result, u)
	}
	return result, rows.Err()
}

func (r *UserRepository) SetStatus(ctx context.Context, id user.UserID, status user.Status) error {
	_, err := r.pool.Exec(ctx,
		`UPDATE users SET status=$1, updated_at=NOW() WHERE id=$2`,
		string(status), id.String(),
	)
	return err
}

const countUsers = `SELECT COUNT(*) FROM users`

func (r *UserRepository) CountAll(ctx context.Context) (int, error) {
	var n int
	err := r.pool.QueryRow(ctx, countUsers).Scan(&n)
	return n, err
}

func scanUser(row pgx.Row) (*user.User, error) {
	var (
		idStr, emailStr, passwordHash string
		firstName, lastName, statusStr string
		createdAt, updatedAt           time.Time
	)
	err := row.Scan(
		&idStr, &emailStr, &passwordHash,
		&firstName, &lastName, &statusStr,
		&createdAt, &updatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, user.ErrNotFound
		}
		return nil, err
	}

	id, err := user.UserIDFrom(idStr)
	if err != nil {
		return nil, err
	}

	return user.Reconstitute(
		id,
		user.EmailFromStore(emailStr),
		user.PasswordFromHash(passwordHash),
		firstName, lastName,
		user.Status(statusStr),
		createdAt, updatedAt,
	), nil
}
