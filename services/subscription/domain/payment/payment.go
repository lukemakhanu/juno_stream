// Package payment models an M-Pesa STK Push payment attempt and its lifecycle.
package payment

import (
	"errors"
	"time"

	"github.com/google/uuid"
)

// PaymentID uniquely identifies an M-Pesa payment attempt.
type PaymentID string

func NewPaymentID() PaymentID      { return PaymentID(uuid.New().String()) }
func (p PaymentID) String() string { return string(p) }

// Status tracks the lifecycle of an STK push from initiation to confirmation.
type Status string

const (
	StatusPending   Status = "pending"   // STK push sent, waiting for user PIN
	StatusCompleted Status = "completed" // Daraja callback: ResultCode 0
	StatusFailed    Status = "failed"    // Daraja callback: non-zero ResultCode
	StatusCancelled Status = "cancelled" // User dismissed the prompt or timed out
)

// MpesaPayment represents a single M-Pesa STK Push transaction.
type MpesaPayment struct {
	id                 PaymentID
	accountID          string // references account.AccountID
	planID             string // references subscription.PlanID
	phoneNumber        string // normalised 254XXXXXXXXX format
	amountKES          int64
	merchantRequestID  string // Daraja MerchantRequestID
	checkoutRequestID  string // Daraja CheckoutRequestID (primary callback key)
	mpesaReceipt       string // populated on success
	resultCode         string // "0" = success
	resultDesc         string
	status             Status
	createdAt          time.Time
	updatedAt          time.Time
}

// Initiate creates a pending MpesaPayment after the STK push is accepted.
func Initiate(accountID, planID, phoneNumber string, amountKES int64, merchantRequestID, checkoutRequestID string) *MpesaPayment {
	now := time.Now().UTC()
	return &MpesaPayment{
		id:                PaymentID(uuid.New().String()),
		accountID:         accountID,
		planID:            planID,
		phoneNumber:       phoneNumber,
		amountKES:         amountKES,
		merchantRequestID: merchantRequestID,
		checkoutRequestID: checkoutRequestID,
		status:            StatusPending,
		createdAt:         now,
		updatedAt:         now,
	}
}

// Reconstitute rebuilds from persisted data.
func Reconstitute(
	id PaymentID,
	accountID, planID, phoneNumber string,
	amountKES int64,
	merchantRequestID, checkoutRequestID, mpesaReceipt, resultCode, resultDesc string,
	status Status,
	createdAt, updatedAt time.Time,
) *MpesaPayment {
	return &MpesaPayment{
		id:                id,
		accountID:         accountID,
		planID:            planID,
		phoneNumber:       phoneNumber,
		amountKES:         amountKES,
		merchantRequestID: merchantRequestID,
		checkoutRequestID: checkoutRequestID,
		mpesaReceipt:      mpesaReceipt,
		resultCode:        resultCode,
		resultDesc:        resultDesc,
		status:            status,
		createdAt:         createdAt,
		updatedAt:         updatedAt,
	}
}

// Complete records a successful Daraja callback.
func (p *MpesaPayment) Complete(receipt, resultCode, resultDesc string) {
	p.mpesaReceipt = receipt
	p.resultCode = resultCode
	p.resultDesc = resultDesc
	p.status = StatusCompleted
	p.updatedAt = time.Now().UTC()
}

// Fail records a failed or cancelled Daraja callback.
func (p *MpesaPayment) Fail(resultCode, resultDesc string) {
	p.resultCode = resultCode
	p.resultDesc = resultDesc
	if resultCode == "1032" { // 1032 = cancelled by user
		p.status = StatusCancelled
	} else {
		p.status = StatusFailed
	}
	p.updatedAt = time.Now().UTC()
}

func (p *MpesaPayment) IsSuccessful() bool { return p.status == StatusCompleted }

func (p *MpesaPayment) ID() PaymentID              { return p.id }
func (p *MpesaPayment) AccountID() string           { return p.accountID }
func (p *MpesaPayment) PlanID() string              { return p.planID }
func (p *MpesaPayment) PhoneNumber() string         { return p.phoneNumber }
func (p *MpesaPayment) AmountKES() int64            { return p.amountKES }
func (p *MpesaPayment) MerchantRequestID() string   { return p.merchantRequestID }
func (p *MpesaPayment) CheckoutRequestID() string   { return p.checkoutRequestID }
func (p *MpesaPayment) MpesaReceipt() string        { return p.mpesaReceipt }
func (p *MpesaPayment) ResultCode() string          { return p.resultCode }
func (p *MpesaPayment) ResultDesc() string          { return p.resultDesc }
func (p *MpesaPayment) Status() Status              { return p.status }
func (p *MpesaPayment) CreatedAt() time.Time        { return p.createdAt }
func (p *MpesaPayment) UpdatedAt() time.Time        { return p.updatedAt }

var (
	ErrNotFound = errors.New("mpesa payment not found")
	ErrDuplicate = errors.New("payment with this checkout request ID already exists")
)
