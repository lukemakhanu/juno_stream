package postgres

import (
	"context"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

// PaymentRow is a flattened view of an mpesa_payment joined with its plan.
type PaymentRow struct {
	ID           string
	AccountID    string
	PlanID       string
	PlanName     string
	PhoneNumber  string
	AmountKES    int64
	MpesaReceipt string
	Status       string
	CreatedAt    time.Time
}

// PaymentRepository provides admin-level read access to mpesa_payments.
type PaymentRepository struct {
	pool *pgxpool.Pool
}

func NewPaymentRepository(pool *pgxpool.Pool) *PaymentRepository {
	return &PaymentRepository{pool: pool}
}

// ListPayments returns paginated rows from mpesa_payments joined with plans.
func (r *PaymentRepository) ListPayments(ctx context.Context, search, status, from, to string, limit, offset int) ([]PaymentRow, error) {
	q, args := buildPaymentQuery(false, search, status, from, to, limit, offset)
	rows, err := r.pool.Query(ctx, q, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var result []PaymentRow
	for rows.Next() {
		var p PaymentRow
		if err := rows.Scan(
			&p.ID, &p.AccountID, &p.PlanID, &p.PlanName,
			&p.PhoneNumber, &p.AmountKES, &p.MpesaReceipt, &p.Status, &p.CreatedAt,
		); err != nil {
			return nil, err
		}
		result = append(result, p)
	}
	if result == nil {
		result = []PaymentRow{}
	}
	return result, rows.Err()
}

// CountPayments returns the total number of payments matching the filters.
func (r *PaymentRepository) CountPayments(ctx context.Context, search, status, from, to string) (int, error) {
	q, args := buildPaymentQuery(true, search, status, from, to, 0, 0)
	var n int
	err := r.pool.QueryRow(ctx, q, args...).Scan(&n)
	return n, err
}

// buildPaymentQuery constructs the SQL and argument slice for both the list and
// count queries. When countOnly is true, limit/offset are ignored.
func buildPaymentQuery(countOnly bool, search, status, from, to string, limit, offset int) (string, []interface{}) {
	var where []string
	var args []interface{}
	idx := 1

	if search != "" {
		like := "%" + search + "%"
		where = append(where, "(mp.phone_number ILIKE $"+itoa2(idx)+" OR mp.mpesa_receipt ILIKE $"+itoa2(idx+1)+")")
		args = append(args, like, like)
		idx += 2
	}
	if status != "" {
		where = append(where, "mp.status = $"+itoa2(idx))
		args = append(args, status)
		idx++
	}
	if from != "" {
		if t, err := time.Parse("2006-01-02", from); err == nil {
			where = append(where, "mp.created_at >= $"+itoa2(idx))
			args = append(args, t)
			idx++
		}
	}
	if to != "" {
		if t, err := time.Parse("2006-01-02", to); err == nil {
			where = append(where, "mp.created_at < $"+itoa2(idx))
			args = append(args, t.Add(24*time.Hour))
			idx++
		}
	}

	whereClause := ""
	if len(where) > 0 {
		whereClause = " WHERE " + strings.Join(where, " AND ")
	}

	base := `FROM mpesa_payments mp
LEFT JOIN plans p ON p.id = mp.plan_id`

	if countOnly {
		return "SELECT COUNT(*) " + base + whereClause, args
	}

	args = append(args, limit, offset)
	lp := itoa2(idx)
	op := itoa2(idx + 1)

	q := `SELECT mp.id, mp.account_id, mp.plan_id, COALESCE(p.name,'') AS plan_name,
       mp.phone_number, mp.amount_kes, COALESCE(mp.mpesa_receipt,'') AS mpesa_receipt,
       mp.status, mp.created_at ` +
		base + whereClause +
		" ORDER BY mp.created_at DESC" +
		" LIMIT $" + lp + " OFFSET $" + op

	return q, args
}

func itoa2(n int) string {
	const digits = "0123456789"
	if n < 10 {
		return string(digits[n])
	}
	return itoa2(n/10) + string(digits[n%10])
}
