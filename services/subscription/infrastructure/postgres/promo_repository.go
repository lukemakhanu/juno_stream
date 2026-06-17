package postgres

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

var ErrPromoNotFound = errors.New("promo code not found or expired")
var ErrPromoExhausted = errors.New("promo code has reached its usage limit")

type PromoCode struct {
	ID          string
	Code        string
	Description string
	DiscountPct int
	MaxUses     int
	Uses        int
	ExpiresAt   *time.Time
	IsActive    bool
	CreatedAt   time.Time
}

type PromoRepository struct{ pool *pgxpool.Pool }

func NewPromoRepository(pool *pgxpool.Pool) *PromoRepository {
	return &PromoRepository{pool: pool}
}

func (r *PromoRepository) Validate(ctx context.Context, code string) (*PromoCode, error) {
	var p PromoCode
	err := r.pool.QueryRow(ctx,
		`SELECT id, code, description, discount_pct, max_uses, uses, expires_at, is_active, created_at
		 FROM promo_codes
		 WHERE code = $1 AND is_active = true AND (expires_at IS NULL OR expires_at > NOW())`,
		code,
	).Scan(&p.ID, &p.Code, &p.Description, &p.DiscountPct, &p.MaxUses, &p.Uses, &p.ExpiresAt, &p.IsActive, &p.CreatedAt)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, ErrPromoNotFound
		}
		return nil, err
	}
	if p.MaxUses > 0 && p.Uses >= p.MaxUses {
		return nil, ErrPromoExhausted
	}
	return &p, nil
}

func (r *PromoRepository) Redeem(ctx context.Context, id string) error {
	result, err := r.pool.Exec(ctx,
		`UPDATE promo_codes SET uses = uses + 1
		 WHERE id = $1 AND (max_uses = 0 OR uses < max_uses)`,
		id,
	)
	if err != nil {
		return err
	}
	if result.RowsAffected() == 0 {
		return ErrPromoExhausted
	}
	return nil
}

func (r *PromoRepository) AdminList(ctx context.Context) ([]PromoCode, error) {
	rows, err := r.pool.Query(ctx,
		`SELECT id, code, description, discount_pct, max_uses, uses, expires_at, is_active, created_at
		 FROM promo_codes ORDER BY created_at DESC`,
	)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var out []PromoCode
	for rows.Next() {
		var p PromoCode
		if err := rows.Scan(&p.ID, &p.Code, &p.Description, &p.DiscountPct, &p.MaxUses, &p.Uses, &p.ExpiresAt, &p.IsActive, &p.CreatedAt); err != nil {
			return nil, err
		}
		out = append(out, p)
	}
	if out == nil {
		out = []PromoCode{}
	}
	return out, rows.Err()
}

func (r *PromoRepository) AdminCreate(ctx context.Context, id, code, description string, discountPct, maxUses int, expiresAt *time.Time) error {
	_, err := r.pool.Exec(ctx,
		`INSERT INTO promo_codes (id, code, description, discount_pct, max_uses, expires_at, created_at)
		 VALUES ($1, $2, $3, $4, $5, $6, NOW())`,
		id, code, description, discountPct, maxUses, expiresAt,
	)
	return err
}

func (r *PromoRepository) AdminDeactivate(ctx context.Context, id string) error {
	_, err := r.pool.Exec(ctx,
		`UPDATE promo_codes SET is_active = false WHERE id = $1`, id,
	)
	return err
}
