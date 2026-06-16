package postgres

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type UserList struct {
	ID        string
	UserID    string
	Name      string
	CreatedAt time.Time
	UpdatedAt time.Time
}

type ListItem struct {
	ShowID   string
	Title    string
	PosterURL string
	AddedAt  time.Time
}

type UserListRepository struct{ pool *pgxpool.Pool }

func NewUserListRepository(pool *pgxpool.Pool) *UserListRepository {
	return &UserListRepository{pool: pool}
}

func (r *UserListRepository) Create(ctx context.Context, id, userID, name string) error {
	now := time.Now().UTC()
	_, err := r.pool.Exec(ctx,
		`INSERT INTO user_lists (id, user_id, name, created_at, updated_at) VALUES ($1,$2,$3,$4,$5)`,
		id, userID, name, now, now,
	)
	return err
}

func (r *UserListRepository) Delete(ctx context.Context, listID, userID string) error {
	result, err := r.pool.Exec(ctx,
		`DELETE FROM user_lists WHERE id=$1 AND user_id=$2`,
		listID, userID,
	)
	if err != nil {
		return err
	}
	if result.RowsAffected() == 0 {
		return errors.New("list not found")
	}
	return nil
}

func (r *UserListRepository) ListByUser(ctx context.Context, userID string) ([]UserList, error) {
	rows, err := r.pool.Query(ctx,
		`SELECT id, user_id, name, created_at, updated_at FROM user_lists WHERE user_id=$1 ORDER BY created_at ASC`,
		userID,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var result []UserList
	for rows.Next() {
		var l UserList
		if err := rows.Scan(&l.ID, &l.UserID, &l.Name, &l.CreatedAt, &l.UpdatedAt); err != nil {
			return nil, err
		}
		result = append(result, l)
	}
	return result, rows.Err()
}

func (r *UserListRepository) AddItem(ctx context.Context, listID, userID, showID string) error {
	// Verify list belongs to user before adding
	var ownerID string
	err := r.pool.QueryRow(ctx, `SELECT user_id FROM user_lists WHERE id=$1`, listID).Scan(&ownerID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return errors.New("list not found")
		}
		return err
	}
	if ownerID != userID {
		return errors.New("forbidden")
	}

	_, err = r.pool.Exec(ctx,
		`INSERT INTO list_items (list_id, show_id, added_at) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`,
		listID, showID, time.Now().UTC(),
	)
	return err
}

func (r *UserListRepository) RemoveItem(ctx context.Context, listID, userID, showID string) error {
	var ownerID string
	err := r.pool.QueryRow(ctx, `SELECT user_id FROM user_lists WHERE id=$1`, listID).Scan(&ownerID)
	if err != nil {
		return errors.New("list not found")
	}
	if ownerID != userID {
		return errors.New("forbidden")
	}
	_, err = r.pool.Exec(ctx, `DELETE FROM list_items WHERE list_id=$1 AND show_id=$2`, listID, showID)
	return err
}

func (r *UserListRepository) GetItems(ctx context.Context, listID, userID string) ([]ListItem, error) {
	var ownerID string
	err := r.pool.QueryRow(ctx, `SELECT user_id FROM user_lists WHERE id=$1`, listID).Scan(&ownerID)
	if err != nil {
		return nil, errors.New("list not found")
	}
	if ownerID != userID {
		return nil, errors.New("forbidden")
	}

	rows, err := r.pool.Query(ctx, `
		SELECT li.show_id, COALESCE(s.title,''), COALESCE(s.poster_url,''), li.added_at
		FROM list_items li
		LEFT JOIN shows s ON s.id = li.show_id
		WHERE li.list_id = $1
		ORDER BY li.added_at DESC
	`, listID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var items []ListItem
	for rows.Next() {
		var it ListItem
		if err := rows.Scan(&it.ShowID, &it.Title, &it.PosterURL, &it.AddedAt); err != nil {
			return nil, err
		}
		items = append(items, it)
	}
	return items, rows.Err()
}

// GetListsContainingShow returns the list IDs (owned by userID) that contain showID.
func (r *UserListRepository) GetListsContainingShow(ctx context.Context, userID, showID string) ([]string, error) {
	rows, err := r.pool.Query(ctx, `
		SELECT ul.id FROM user_lists ul
		JOIN list_items li ON li.list_id = ul.id
		WHERE ul.user_id=$1 AND li.show_id=$2
	`, userID, showID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var ids []string
	for rows.Next() {
		var id string
		if err := rows.Scan(&id); err != nil {
			return nil, err
		}
		ids = append(ids, id)
	}
	return ids, rows.Err()
}
