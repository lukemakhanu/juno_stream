package mpesa

// Adapter wraps Client to satisfy the application-layer MpesaSTKPort interface.
// This keeps the application layer free of Daraja-specific types.
type Adapter struct {
	client *Client
}

func NewAdapter(client *Client) *Adapter {
	return &Adapter{client: client}
}

// InitiateSTKPush satisfies command.MpesaSTKPort.
func (a *Adapter) InitiateSTKPush(phone string, amountKES int64, accountRef, description string) (merchantRequestID, checkoutRequestID, customerMessage string, err error) {
	result, err := a.client.InitiateSTKPush(phone, amountKES, accountRef, description)
	if err != nil {
		return "", "", "", err
	}
	return result.MerchantRequestID, result.CheckoutRequestID, result.CustomerMessage, nil
}
