package http

import (
	"encoding/json"
	"io"
	"log"
	"net/http"

	mpesaclient "github.com/lukemakhanu/juno_stream/services/subscription/infrastructure/mpesa"
	"github.com/lukemakhanu/juno_stream/services/subscription/application/command"
)

// MpesaHandler exposes:
//   POST /v1/accounts/{accountID}/mpesa   — initiate STK push
//   POST /webhooks/mpesa                  — receive Daraja STK callback
type MpesaHandler struct {
	initiate *command.InitiateMpesaPaymentHandler
	callback *command.HandleMpesaCallbackHandler
}

func NewMpesaHandler(
	initiate *command.InitiateMpesaPaymentHandler,
	callback *command.HandleMpesaCallbackHandler,
) *MpesaHandler {
	return &MpesaHandler{initiate: initiate, callback: callback}
}

// HandleInitiate is mounted at POST /v1/accounts/{accountID}/mpesa.
func (h *MpesaHandler) HandleInitiate(w http.ResponseWriter, r *http.Request) {
	// accountID comes from the URL param (chi sets it); read via query param fallback for now.
	accountID := r.PathValue("accountID")
	userID := r.Header.Get("X-User-ID")
	if accountID == "" || userID == "" {
		writeError(w, http.StatusBadRequest, "account ID and user identity are required")
		return
	}

	var body struct {
		PlanID      string `json:"plan_id"`
		PhoneNumber string `json:"phone_number"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.PlanID == "" || body.PhoneNumber == "" {
		writeError(w, http.StatusBadRequest, "plan_id and phone_number are required")
		return
	}

	result, err := h.initiate.Handle(r.Context(), command.InitiateMpesaPaymentCommand{
		AccountID:   accountID,
		PlanID:      body.PlanID,
		PhoneNumber: body.PhoneNumber,
	})
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	writeJSON(w, http.StatusAccepted, map[string]string{
		"payment_id":       result.PaymentID,
		"customer_message": result.CustomerMessage,
	})
}

// HandleCallback is mounted at POST /webhooks/mpesa.
// Daraja sends the STK push result here; we must always respond 200.
func (h *MpesaHandler) HandleCallback(w http.ResponseWriter, r *http.Request) {
	body, err := io.ReadAll(io.LimitReader(r.Body, 65536))
	if err != nil {
		w.WriteHeader(http.StatusOK) // still 200 so Daraja doesn't retry
		return
	}

	cb, err := mpesaclient.ParseCallback(body)
	if err != nil {
		log.Printf("mpesa callback parse error: %v", err)
		w.WriteHeader(http.StatusOK)
		return
	}

	if err := h.callback.Handle(r.Context(), command.HandleMpesaCallbackCommand{
		CheckoutRequestID: cb.CheckoutRequestID,
		MerchantRequestID: cb.MerchantRequestID,
		ResultCode:        cb.ResultCode,
		ResultDesc:        cb.ResultDesc,
		MpesaReceipt:      cb.MpesaReceipt,
		AmountKES:         cb.Amount,
	}); err != nil {
		log.Printf("mpesa callback handler error: %v", err)
	}

	// Daraja requires a specific JSON acknowledgement.
	writeJSON(w, http.StatusOK, map[string]interface{}{
		"ResultCode": 0,
		"ResultDesc": "Accepted",
	})
}
