package postgres

import (
	"context"
	"errors"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/lukemakhanu/juno_stream/services/subscription/domain/payment"
)

type MpesaRepository struct {
	pool *pgxpool.Pool
}

func NewMpesaRepository(pool *pgxpool.Pool) *MpesaRepository {
	return &MpesaRepository{pool: pool}
}

const insertMpesaPayment = `
INSERT INTO mpesa_payments
  (id, account_id, plan_id, phone_number, amount_kes,
   merchant_request_id, checkout_request_id, mpesa_receipt,
   result_code, result_desc, status, created_at, updated_at)
VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`

func (r *MpesaRepository) Save(ctx context.Context, p *payment.MpesaPayment) error {
	_, err := r.pool.Exec(ctx, insertMpesaPayment,
		p.ID().String(),
		p.AccountID(),
		p.PlanID(),
		p.PhoneNumber(),
		p.AmountKES(),
		p.MerchantRequestID(),
		p.CheckoutRequestID(),
		p.MpesaReceipt(),
		p.ResultCode(),
		p.ResultDesc(),
		string(p.Status()),
		p.CreatedAt(),
		p.UpdatedAt(),
	)
	return err
}

const updateMpesaPayment = `
UPDATE mpesa_payments
SET mpesa_receipt=$1, result_code=$2, result_desc=$3, status=$4, updated_at=$5
WHERE checkout_request_id=$6`

func (r *MpesaRepository) Update(ctx context.Context, p *payment.MpesaPayment) error {
	_, err := r.pool.Exec(ctx, updateMpesaPayment,
		p.MpesaReceipt(),
		p.ResultCode(),
		p.ResultDesc(),
		string(p.Status()),
		p.UpdatedAt(),
		p.CheckoutRequestID(),
	)
	return err
}

const selectMpesaByCheckoutID = `
SELECT id, account_id, plan_id, phone_number, amount_kes,
       merchant_request_id, checkout_request_id, mpesa_receipt,
       result_code, result_desc, status, created_at, updated_at
FROM mpesa_payments WHERE checkout_request_id=$1`

func (r *MpesaRepository) FindByCheckoutRequestID(ctx context.Context, checkoutID string) (*payment.MpesaPayment, error) {
	row := r.pool.QueryRow(ctx, selectMpesaByCheckoutID, checkoutID)
	return scanMpesaPayment(row)
}

const selectMpesaByAccount = `
SELECT id, account_id, plan_id, phone_number, amount_kes,
       merchant_request_id, checkout_request_id, mpesa_receipt,
       result_code, result_desc, status, created_at, updated_at
FROM mpesa_payments WHERE account_id=$1 ORDER BY created_at DESC`

func (r *MpesaRepository) FindByAccountID(ctx context.Context, accountID string) ([]*payment.MpesaPayment, error) {
	rows, err := r.pool.Query(ctx, selectMpesaByAccount, accountID)
	if err != nil {
		return nil, err
	}
	defer rows.Close()

	var results []*payment.MpesaPayment
	for rows.Next() {
		p, err := scanMpesaPayment(rows)
		if err != nil {
			return nil, err
		}
		results = append(results, p)
	}
	return results, rows.Err()
}

func scanMpesaPayment(row pgx.Row) (*payment.MpesaPayment, error) {
	var (
		idStr, accountID, planID, phoneNumber    string
		amountKES                                int64
		merchantReqID, checkoutReqID, receipt    string
		resultCode, resultDesc, statusStr        string
		createdAt, updatedAt                     time.Time
	)
	err := row.Scan(
		&idStr, &accountID, &planID, &phoneNumber, &amountKES,
		&merchantReqID, &checkoutReqID, &receipt,
		&resultCode, &resultDesc, &statusStr,
		&createdAt, &updatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			return nil, payment.ErrNotFound
		}
		return nil, err
	}

	return payment.Reconstitute(
		payment.PaymentID(idStr),
		accountID, planID, phoneNumber,
		amountKES,
		merchantReqID, checkoutReqID, receipt, resultCode, resultDesc,
		payment.Status(statusStr),
		createdAt, updatedAt,
	), nil
}
