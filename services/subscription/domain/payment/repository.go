package payment

import "context"

// Repository defines persistence operations for MpesaPayment.
type Repository interface {
	Save(ctx context.Context, p *MpesaPayment) error
	Update(ctx context.Context, p *MpesaPayment) error
	FindByCheckoutRequestID(ctx context.Context, checkoutRequestID string) (*MpesaPayment, error)
	FindByAccountID(ctx context.Context, accountID string) ([]*MpesaPayment, error)
}
