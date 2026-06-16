// Package mpesa wraps the Safaricom Daraja API for M-Pesa STK Push payments.
package mpesa

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"
)

// Env selects between Daraja sandbox and production endpoints.
type Env string

const (
	EnvSandbox    Env = "sandbox"
	EnvProduction Env = "production"
)

// Client is a thin wrapper around the Daraja REST API.
type Client struct {
	consumerKey       string
	consumerSecret    string
	businessShortCode string
	passkey           string
	callbackURL       string
	env               Env
	http              *http.Client
}

func NewClient(consumerKey, consumerSecret, businessShortCode, passkey, callbackURL string, env Env) *Client {
	return &Client{
		consumerKey:       consumerKey,
		consumerSecret:    consumerSecret,
		businessShortCode: businessShortCode,
		passkey:           passkey,
		callbackURL:       callbackURL,
		env:               env,
		http:              &http.Client{Timeout: 30 * time.Second},
	}
}

func (c *Client) baseURL() string {
	if c.env == EnvProduction {
		return "https://api.safaricom.co.ke"
	}
	return "https://sandbox.safaricom.co.ke"
}

// ── OAuth ─────────────────────────────────────────────────────────────────────

func (c *Client) accessToken() (string, error) {
	url := c.baseURL() + "/oauth/v1/generate?grant_type=client_credentials"
	req, err := http.NewRequest(http.MethodGet, url, nil)
	if err != nil {
		return "", err
	}
	creds := base64.StdEncoding.EncodeToString([]byte(c.consumerKey + ":" + c.consumerSecret))
	req.Header.Set("Authorization", "Basic "+creds)

	resp, err := c.http.Do(req)
	if err != nil {
		return "", fmt.Errorf("mpesa oauth: %w", err)
	}
	defer resp.Body.Close()

	var result struct {
		AccessToken string `json:"access_token"`
	}
	if err := json.NewDecoder(resp.Body).Decode(&result); err != nil {
		return "", fmt.Errorf("mpesa oauth parse: %w", err)
	}
	if result.AccessToken == "" {
		return "", fmt.Errorf("mpesa oauth: empty token in response")
	}
	return result.AccessToken, nil
}

// ── STK Push ──────────────────────────────────────────────────────────────────

// STKPushResult contains the Daraja response for a successful STK push initiation.
type STKPushResult struct {
	MerchantRequestID string
	CheckoutRequestID string
	CustomerMessage   string
}

// InitiateSTKPush sends an STK push prompt to the customer's phone.
// phone must be a Kenyan number (any common format; NormalizePhone is applied internally).
func (c *Client) InitiateSTKPush(phone string, amountKES int64, accountRef, description string) (*STKPushResult, error) {
	token, err := c.accessToken()
	if err != nil {
		return nil, err
	}

	timestamp := time.Now().Format("20060102150405")
	password := base64.StdEncoding.EncodeToString(
		[]byte(c.businessShortCode + c.passkey + timestamp),
	)

	payload := map[string]interface{}{
		"BusinessShortCode": c.businessShortCode,
		"Password":          password,
		"Timestamp":         timestamp,
		"TransactionType":   "CustomerPayBillOnline",
		"Amount":            amountKES,
		"PartyA":            NormalizePhone(phone),
		"PartyB":            c.businessShortCode,
		"PhoneNumber":       NormalizePhone(phone),
		"CallBackURL":       c.callbackURL,
		"AccountReference":  accountRef,
		"TransactionDesc":   description,
	}

	body, _ := json.Marshal(payload)
	url := c.baseURL() + "/mpesa/stkpush/v1/processrequest"

	req, err := http.NewRequest(http.MethodPost, url, bytes.NewBuffer(body))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Authorization", "Bearer "+token)
	req.Header.Set("Content-Type", "application/json")

	resp, err := c.http.Do(req)
	if err != nil {
		return nil, fmt.Errorf("mpesa stk push: %w", err)
	}
	defer resp.Body.Close()

	raw, _ := io.ReadAll(resp.Body)

	var result struct {
		MerchantRequestID   string `json:"MerchantRequestID"`
		CheckoutRequestID   string `json:"CheckoutRequestID"`
		ResponseCode        string `json:"ResponseCode"`
		ResponseDescription string `json:"ResponseDescription"`
		CustomerMessage     string `json:"CustomerMessage"`
	}
	if err := json.Unmarshal(raw, &result); err != nil {
		return nil, fmt.Errorf("mpesa stk push parse: %w", err)
	}
	if result.ResponseCode != "0" {
		return nil, fmt.Errorf("mpesa stk push rejected: %s", result.ResponseDescription)
	}

	return &STKPushResult{
		MerchantRequestID: result.MerchantRequestID,
		CheckoutRequestID: result.CheckoutRequestID,
		CustomerMessage:   result.CustomerMessage,
	}, nil
}

// ── Callback types ────────────────────────────────────────────────────────────

// Callback is the parsed body of a Daraja STK Push result callback.
type Callback struct {
	CheckoutRequestID string
	MerchantRequestID string
	ResultCode        string
	ResultDesc        string
	MpesaReceipt      string // populated only on success (ResultCode == "0")
	Amount            int64
	PhoneNumber       string
}

// ParseCallback parses the raw JSON body sent by Daraja to your callback endpoint.
func ParseCallback(body []byte) (*Callback, error) {
	var envelope struct {
		Body struct {
			STKCallback struct {
				MerchantRequestID string `json:"MerchantRequestID"`
				CheckoutRequestID string `json:"CheckoutRequestID"`
				ResultCode        int    `json:"ResultCode"`
				ResultDesc        string `json:"ResultDesc"`
				CallbackMetadata  struct {
					Item []struct {
						Name  string      `json:"Name"`
						Value interface{} `json:"Value"`
					} `json:"Item"`
				} `json:"CallbackMetadata"`
			} `json:"stkCallback"`
		} `json:"Body"`
	}

	if err := json.Unmarshal(body, &envelope); err != nil {
		return nil, fmt.Errorf("mpesa callback parse: %w", err)
	}

	cb := &envelope.Body.STKCallback
	result := &Callback{
		CheckoutRequestID: cb.CheckoutRequestID,
		MerchantRequestID: cb.MerchantRequestID,
		ResultCode:        fmt.Sprintf("%d", cb.ResultCode),
		ResultDesc:        cb.ResultDesc,
	}

	// Metadata is only present when ResultCode == 0
	for _, item := range cb.CallbackMetadata.Item {
		switch item.Name {
		case "MpesaReceiptNumber":
			result.MpesaReceipt = fmt.Sprintf("%v", item.Value)
		case "Amount":
			if v, ok := item.Value.(float64); ok {
				result.Amount = int64(v)
			}
		case "PhoneNumber":
			result.PhoneNumber = fmt.Sprintf("%.0f", item.Value)
		}
	}

	return result, nil
}

// ── Helpers ───────────────────────────────────────────────────────────────────

// NormalizePhone converts any common Kenyan phone format to 254XXXXXXXXX.
// Accepts: 07XXXXXXXX, 01XXXXXXXX, +254XXXXXXXXX, 254XXXXXXXXX
func NormalizePhone(phone string) string {
	phone = strings.ReplaceAll(phone, " ", "")
	phone = strings.ReplaceAll(phone, "-", "")
	phone = strings.TrimPrefix(phone, "+")
	if strings.HasPrefix(phone, "0") {
		return "254" + phone[1:]
	}
	if !strings.HasPrefix(phone, "254") {
		return "254" + phone
	}
	return phone
}
