package postgres

import (
	"context"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

type AnalyticsRepository struct {
	pool *pgxpool.Pool
}

func NewAnalyticsRepository(pool *pgxpool.Pool) *AnalyticsRepository {
	return &AnalyticsRepository{pool: pool}
}

type SubReportRow struct {
	PlanID           string
	PlanName         string
	BillingInterval  string
	PriceKES         int64
	Count            int
	RevenueKES       int64
}

type DailyPoint struct {
	Day        string // "2026-01-15"
	Value      int64
}

type SubReport struct {
	ActiveSubs           int
	TrialingSubs         int
	PastDueSubs          int
	CancelledSubs        int
	ExpiredSubs          int
	TotalRevenueKES      int64
	NewSubsInPeriod      int
	CancelledInPeriod    int
	ByPlan               []SubReportRow
	RevenueByDay         []DailyPoint
	NewSubsByDay         []DailyPoint
}

func (r *AnalyticsRepository) GetReport(ctx context.Context, from, to time.Time) (*SubReport, error) {
	report := &SubReport{}

	// Overall status counts (all time)
	statusRows, err := r.pool.Query(ctx, `
		SELECT status, COUNT(*) FROM subscriptions GROUP BY status`)
	if err != nil {
		return nil, err
	}
	defer statusRows.Close()
	for statusRows.Next() {
		var status string
		var count int
		if err := statusRows.Scan(&status, &count); err != nil {
			return nil, err
		}
		switch status {
		case "active":
			report.ActiveSubs = count
		case "trialing":
			report.TrialingSubs = count
		case "past_due":
			report.PastDueSubs = count
		case "cancelled":
			report.CancelledSubs = count
		case "expired":
			report.ExpiredSubs = count
		}
	}
	statusRows.Close()

	// Total accumulated revenue from active/trialing subs (annualised proxy: sum plan price)
	err = r.pool.QueryRow(ctx, `
		SELECT COALESCE(SUM(p.price_kes), 0)
		FROM subscriptions s
		JOIN plans p ON s.plan_id = p.id
		WHERE s.status IN ('active','trialing')
	`).Scan(&report.TotalRevenueKES)
	if err != nil {
		return nil, err
	}

	// New subs in period
	err = r.pool.QueryRow(ctx, `
		SELECT COUNT(*) FROM subscriptions WHERE created_at >= $1 AND created_at < $2`,
		from, to).Scan(&report.NewSubsInPeriod)
	if err != nil {
		return nil, err
	}

	// Cancelled in period
	err = r.pool.QueryRow(ctx, `
		SELECT COUNT(*) FROM subscriptions WHERE status='cancelled' AND updated_at >= $1 AND updated_at < $2`,
		from, to).Scan(&report.CancelledInPeriod)
	if err != nil {
		return nil, err
	}

	// Breakdown by plan (active subs)
	planRows, err := r.pool.Query(ctx, `
		SELECT p.id, p.name, p.billing_interval, p.price_kes,
		       COUNT(s.id) as count,
		       COUNT(s.id) * p.price_kes as revenue
		FROM subscriptions s
		JOIN plans p ON s.plan_id = p.id
		WHERE s.status IN ('active','trialing')
		GROUP BY p.id, p.name, p.billing_interval, p.price_kes
		ORDER BY revenue DESC`)
	if err != nil {
		return nil, err
	}
	defer planRows.Close()
	for planRows.Next() {
		var row SubReportRow
		if err := planRows.Scan(&row.PlanID, &row.PlanName, &row.BillingInterval, &row.PriceKES, &row.Count, &row.RevenueKES); err != nil {
			return nil, err
		}
		report.ByPlan = append(report.ByPlan, row)
	}
	planRows.Close()

	// Daily revenue (new subs created per day × plan price) in period
	revRows, err := r.pool.Query(ctx, `
		SELECT DATE(s.created_at)::text as day, SUM(p.price_kes) as revenue
		FROM subscriptions s
		JOIN plans p ON s.plan_id = p.id
		WHERE s.created_at >= $1 AND s.created_at < $2
		GROUP BY DATE(s.created_at) ORDER BY DATE(s.created_at)`, from, to)
	if err != nil {
		return nil, err
	}
	defer revRows.Close()
	for revRows.Next() {
		var dp DailyPoint
		if err := revRows.Scan(&dp.Day, &dp.Value); err != nil {
			return nil, err
		}
		report.RevenueByDay = append(report.RevenueByDay, dp)
	}
	revRows.Close()

	// Daily new subscriptions in period
	newRows, err := r.pool.Query(ctx, `
		SELECT DATE(created_at)::text as day, COUNT(*) as count
		FROM subscriptions
		WHERE created_at >= $1 AND created_at < $2
		GROUP BY day ORDER BY day`, from, to)
	if err != nil {
		return nil, err
	}
	defer newRows.Close()
	for newRows.Next() {
		var dp DailyPoint
		if err := newRows.Scan(&dp.Day, &dp.Value); err != nil {
			return nil, err
		}
		report.NewSubsByDay = append(report.NewSubsByDay, dp)
	}
	newRows.Close()

	return report, nil
}
