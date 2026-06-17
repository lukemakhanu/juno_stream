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

func (r *UserRepository) Search(ctx context.Context, q string, limit, offset int) ([]*user.User, error) {
	pattern := "%" + q + "%"
	rows, err := r.pool.Query(ctx, `
		SELECT id, email, password_hash, first_name, last_name, status, created_at, updated_at
		FROM users
		WHERE email ILIKE $1 OR first_name ILIKE $1 OR last_name ILIKE $1
		   OR (first_name || ' ' || last_name) ILIKE $1
		ORDER BY created_at DESC LIMIT $2 OFFSET $3`,
		pattern, limit, offset)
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

func (r *UserRepository) CountSearch(ctx context.Context, q string) (int, error) {
	pattern := "%" + q + "%"
	var n int
	err := r.pool.QueryRow(ctx, `
		SELECT COUNT(*) FROM users
		WHERE email ILIKE $1 OR first_name ILIKE $1 OR last_name ILIKE $1
		   OR (first_name || ' ' || last_name) ILIKE $1`,
		pattern).Scan(&n)
	return n, err
}

type UserReport struct {
	TotalUsers        int
	ActiveUsers       int
	SuspendedUsers    int
	NewUsersInPeriod  int
	RegsByDay         []DailyPoint
}

type DailyPoint struct {
	Day   string
	Value int64
}

func (r *UserRepository) GetReport(ctx context.Context, from, to time.Time) (*UserReport, error) {
	rep := &UserReport{}

	row := r.pool.QueryRow(ctx, `SELECT COUNT(*), COUNT(*) FILTER (WHERE status='active'), COUNT(*) FILTER (WHERE status='suspended') FROM users`)
	if err := row.Scan(&rep.TotalUsers, &rep.ActiveUsers, &rep.SuspendedUsers); err != nil {
		return nil, err
	}

	if err := r.pool.QueryRow(ctx, `SELECT COUNT(*) FROM users WHERE created_at >= $1 AND created_at < $2`, from, to).Scan(&rep.NewUsersInPeriod); err != nil {
		return nil, err
	}

	rows, err := r.pool.Query(ctx, `
		SELECT DATE(created_at)::text as day, COUNT(*) FROM users
		WHERE created_at >= $1 AND created_at < $2
		GROUP BY day ORDER BY day`, from, to)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	for rows.Next() {
		var dp DailyPoint
		if err := rows.Scan(&dp.Day, &dp.Value); err != nil {
			return nil, err
		}
		rep.RegsByDay = append(rep.RegsByDay, dp)
	}
	return rep, rows.Err()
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

// ── Notification preferences ─────────────────────────────────────────────────

type NotifyPrefs struct {
	NewShows bool `json:"notify_new_shows"`
	Digest   bool `json:"notify_digest"`
}

func (r *UserRepository) GetNotifyPrefs(ctx context.Context, userID string) (NotifyPrefs, error) {
	var p NotifyPrefs
	err := r.pool.QueryRow(ctx,
		`SELECT notify_new_shows, notify_digest FROM users WHERE id=$1`, userID,
	).Scan(&p.NewShows, &p.Digest)
	return p, err
}

type NotifyUser struct {
	Email     string
	FirstName string
}

func (r *UserRepository) FindUsersWithNewShowNotify(ctx context.Context) ([]NotifyUser, error) {
	rows, err := r.pool.Query(ctx,
		`SELECT email, first_name FROM users WHERE notify_new_shows = true AND status = 'active'`,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []NotifyUser
	for rows.Next() {
		var u NotifyUser
		if err := rows.Scan(&u.Email, &u.FirstName); err != nil {
			return nil, err
		}
		out = append(out, u)
	}
	return out, rows.Err()
}

func (r *UserRepository) SetNotifyPrefs(ctx context.Context, userID string, newShows, digest bool) error {
	_, err := r.pool.Exec(ctx,
		`UPDATE users SET notify_new_shows=$1, notify_digest=$2, updated_at=NOW() WHERE id=$3`,
		newShows, digest, userID,
	)
	return err
}

// ── TOTP / 2FA ────────────────────────────────────────────────────────────────

type TOTPState struct {
	Secret  string `json:"totp_secret"`
	Enabled bool   `json:"totp_enabled"`
}

func (r *UserRepository) GetTOTP(ctx context.Context, userID string) (TOTPState, error) {
	var s TOTPState
	err := r.pool.QueryRow(ctx,
		`SELECT totp_secret, totp_enabled FROM users WHERE id=$1`, userID,
	).Scan(&s.Secret, &s.Enabled)
	return s, err
}

func (r *UserRepository) SetTOTPSecret(ctx context.Context, userID, secret string) error {
	_, err := r.pool.Exec(ctx,
		`UPDATE users SET totp_secret=$1, updated_at=NOW() WHERE id=$2`, secret, userID,
	)
	return err
}

func (r *UserRepository) SetTOTPEnabled(ctx context.Context, userID string, enabled bool) error {
	_, err := r.pool.Exec(ctx,
		`UPDATE users SET totp_enabled=$1, updated_at=NOW() WHERE id=$2`, enabled, userID,
	)
	return err
}

func (r *UserRepository) Delete(ctx context.Context, userID string) error {
	_, err := r.pool.Exec(ctx, `DELETE FROM users WHERE id = $1`, userID)
	return err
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
