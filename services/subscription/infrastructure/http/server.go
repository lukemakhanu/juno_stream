package http

import (
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"

	"github.com/lukemakhanu/juno_stream/services/subscription/application/command"
	"github.com/lukemakhanu/juno_stream/services/subscription/application/query"
	subpostgres "github.com/lukemakhanu/juno_stream/services/subscription/infrastructure/postgres"
)

// TokenVerifier is satisfied by infrastructure/token.JWTService.
type TokenVerifier interface {
	Verify(token string) (string, bool, error)
}

type Server struct {
	port string

	createAccount    *command.CreateAccountHandler
	addMember        *command.AddFamilyMemberHandler
	removeMember     *command.RemoveFamilyMemberHandler
	initiateCheckout command.CheckoutPort
	cancelSub        *command.CancelSubscriptionHandler

	getAccount *query.GetAccountHandler
	listPlans  *query.ListPlansHandler

	paymentRepo   *subpostgres.PaymentRepository
	analyticsRepo *subpostgres.AnalyticsRepository
	settingsRepo  *subpostgres.SettingsRepository
	planRepo      *subpostgres.PlanRepository
	promoRepo     *subpostgres.PromoRepository
	adminKey      string
	jwt           TokenVerifier
}

func NewServer(
	port string,
	createAccount    *command.CreateAccountHandler,
	addMember        *command.AddFamilyMemberHandler,
	removeMember     *command.RemoveFamilyMemberHandler,
	initiateCheckout command.CheckoutPort,
	cancelSub        *command.CancelSubscriptionHandler,
	getAccount       *query.GetAccountHandler,
	listPlans        *query.ListPlansHandler,
	paymentRepo      *subpostgres.PaymentRepository,
	analyticsRepo    *subpostgres.AnalyticsRepository,
	settingsRepo     *subpostgres.SettingsRepository,
	planRepo         *subpostgres.PlanRepository,
	promoRepo        *subpostgres.PromoRepository,
	adminKey         string,
	jwt              TokenVerifier,
) *Server {
	return &Server{
		port:             port,
		createAccount:    createAccount,
		addMember:        addMember,
		removeMember:     removeMember,
		initiateCheckout: initiateCheckout,
		cancelSub:        cancelSub,
		getAccount:       getAccount,
		listPlans:        listPlans,
		paymentRepo:      paymentRepo,
		analyticsRepo:    analyticsRepo,
		settingsRepo:     settingsRepo,
		planRepo:         planRepo,
		promoRepo:        promoRepo,
		adminKey:         adminKey,
		jwt:              jwt,
	}
}

func (s *Server) Handler() http.Handler {
	r := chi.NewRouter()
	r.Use(middleware.Recoverer)
	r.Use(corsMiddleware)
	r.Use(s.jwtMiddleware)

	r.Route("/v1", func(r chi.Router) {
		r.Get("/plans", s.handleListPlans)

		r.Post("/accounts", s.handleCreateAccount)
		r.Get("/accounts/me", s.handleGetMyAccount)
		r.Post("/accounts/{accountID}/members", s.handleAddMember)
		r.Delete("/accounts/{accountID}/members/{userID}", s.handleRemoveMember)
		r.Post("/accounts/{accountID}/checkout", s.handleInitiateCheckout)
		r.Delete("/accounts/{accountID}/subscription", s.handleCancelSubscription)

		r.With(s.requireAdminKey).Get("/admin/payments", s.handleAdminListPayments)
		r.With(s.requireAdminKey).Get("/admin/reports", s.handleAdminReports)
		r.Post("/promo/validate", s.handleValidatePromo)
		r.With(s.requireAdminKey).Get("/admin/settings", s.handleAdminGetSettings)
		r.With(s.requireAdminKey).Put("/admin/settings", s.handleAdminUpdateSettings)
		r.With(s.requireAdminKey).Get("/admin/plans", s.handleAdminListPlans)
		r.With(s.requireAdminKey).Put("/admin/plans/{planID}", s.handleAdminUpdatePlan)
		r.With(s.requireAdminKey).Get("/admin/promo-codes", s.handleAdminListPromos)
		r.With(s.requireAdminKey).Post("/admin/promo-codes", s.handleAdminCreatePromo)
		r.With(s.requireAdminKey).Delete("/admin/promo-codes/{id}", s.handleAdminDeactivatePromo)
	})

	return r
}

func (s *Server) Addr() string { return fmt.Sprintf(":%s", s.port) }

// ── Middleware ────────────────────────────────────────────────────────────────

func corsMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		origin := r.Header.Get("Origin")
		if origin == "http://localhost:5173" || origin == "http://localhost:5174" {
			w.Header().Set("Access-Control-Allow-Origin", origin)
		}
		w.Header().Set("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type,Authorization")
		w.Header().Set("Access-Control-Allow-Credentials", "true")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

// jwtMiddleware extracts the Bearer token and sets X-User-ID so handlers
// don't need to know about JWT directly.
func (s *Server) jwtMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		auth := r.Header.Get("Authorization")
		if strings.HasPrefix(auth, "Bearer ") && s.jwt != nil {
			if userID, _, err := s.jwt.Verify(strings.TrimPrefix(auth, "Bearer ")); err == nil {
				r.Header.Set("X-User-ID", userID)
			}
		}
		next.ServeHTTP(w, r)
	})
}

// ── Handlers ──────────────────────────────────────────────────────────────────

func (s *Server) handleListPlans(w http.ResponseWriter, r *http.Request) {
	plans, err := s.listPlans.Handle(r.Context())
	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"plans": plans})
}

func (s *Server) handleCreateAccount(w http.ResponseWriter, r *http.Request) {
	ownerID := r.Header.Get("X-User-ID")
	if ownerID == "" {
		writeError(w, http.StatusUnauthorized, "authentication required")
		return
	}
	result, err := s.createAccount.Handle(r.Context(), command.CreateAccountCommand{OwnerUserID: ownerID})
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	writeJSON(w, http.StatusCreated, map[string]string{"account_id": result.AccountID})
}

func (s *Server) handleGetMyAccount(w http.ResponseWriter, r *http.Request) {
	userID := r.Header.Get("X-User-ID")
	if userID == "" {
		writeError(w, http.StatusUnauthorized, "authentication required")
		return
	}
	view, err := s.getAccount.Handle(r.Context(), query.GetAccountQuery{UserID: userID})
	if err != nil {
		writeError(w, http.StatusNotFound, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, view)
}

func (s *Server) handleAddMember(w http.ResponseWriter, r *http.Request) {
	accountID := chi.URLParam(r, "accountID")
	requestorID := r.Header.Get("X-User-ID")
	var body struct {
		MemberUserID string `json:"member_user_id"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.MemberUserID == "" {
		writeError(w, http.StatusBadRequest, "member_user_id is required")
		return
	}
	if err := s.addMember.Handle(r.Context(), command.AddFamilyMemberCommand{
		AccountID:    accountID,
		RequestorID:  requestorID,
		MemberUserID: body.MemberUserID,
	}); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleRemoveMember(w http.ResponseWriter, r *http.Request) {
	if err := s.removeMember.Handle(r.Context(), command.RemoveFamilyMemberCommand{
		AccountID:    chi.URLParam(r, "accountID"),
		RequestorID:  r.Header.Get("X-User-ID"),
		MemberUserID: chi.URLParam(r, "userID"),
	}); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleInitiateCheckout(w http.ResponseWriter, r *http.Request) {
	if s.initiateCheckout == nil {
		writeError(w, http.StatusServiceUnavailable, "Stripe not configured")
		return
	}
	var body struct {
		PlanID     string `json:"plan_id"`
		SuccessURL string `json:"success_url"`
		CancelURL  string `json:"cancel_url"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}
	result, err := s.initiateCheckout.Handle(r.Context(), command.InitiateCheckoutCommand{
		AccountID:  chi.URLParam(r, "accountID"),
		PlanID:     body.PlanID,
		SuccessURL: body.SuccessURL,
		CancelURL:  body.CancelURL,
	})
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"checkout_url": result.CheckoutURL})
}

func (s *Server) handleCancelSubscription(w http.ResponseWriter, r *http.Request) {
	if err := s.cancelSub.Handle(r.Context(), command.CancelSubscriptionCommand{
		AccountID:   chi.URLParam(r, "accountID"),
		RequestorID: r.Header.Get("X-User-ID"),
	}); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// ── Admin ─────────────────────────────────────────────────────────────────────

func (s *Server) requireAdminKey(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if s.adminKey != "" && r.Header.Get("X-Admin-Key") != s.adminKey {
			writeError(w, http.StatusUnauthorized, "invalid admin key")
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (s *Server) handleAdminListPayments(w http.ResponseWriter, r *http.Request) {
	search := r.URL.Query().Get("q")
	status := r.URL.Query().Get("status")
	from := r.URL.Query().Get("from")
	to := r.URL.Query().Get("to")
	limit := 25
	offset := 0
	if v := r.URL.Query().Get("limit"); v != "" {
		if n := parseInt(v); n > 0 {
			limit = n
		}
	}
	if v := r.URL.Query().Get("offset"); v != "" {
		if n := parseInt(v); n >= 0 {
			offset = n
		}
	}

	payments, err := s.paymentRepo.ListPayments(r.Context(), search, status, from, to, limit, offset)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal server error")
		return
	}
	total, err := s.paymentRepo.CountPayments(r.Context(), search, status, from, to)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal server error")
		return
	}

	type paymentView struct {
		ID           string `json:"id"`
		AccountID    string `json:"account_id"`
		PlanID       string `json:"plan_id"`
		PlanName     string `json:"plan_name"`
		PhoneNumber  string `json:"phone_number"`
		AmountKES    int64  `json:"amount_kes"`
		MpesaReceipt string `json:"mpesa_receipt"`
		Status       string `json:"status"`
		CreatedAt    string `json:"created_at"`
	}
	out := make([]paymentView, 0, len(payments))
	for _, p := range payments {
		out = append(out, paymentView{
			ID:           p.ID,
			AccountID:    p.AccountID,
			PlanID:       p.PlanID,
			PlanName:     p.PlanName,
			PhoneNumber:  p.PhoneNumber,
			AmountKES:    p.AmountKES,
			MpesaReceipt: p.MpesaReceipt,
			Status:       p.Status,
			CreatedAt:    p.CreatedAt.Format(time.RFC3339),
		})
	}
	writeJSON(w, http.StatusOK, map[string]any{"payments": out, "total": total})
}

func parseInt(s string) int {
	n := 0
	for _, c := range s {
		if c < '0' || c > '9' {
			return -1
		}
		n = n*10 + int(c-'0')
	}
	return n
}

func (s *Server) handleAdminReports(w http.ResponseWriter, r *http.Request) {
	now := time.Now().UTC()
	from := now.AddDate(0, -1, 0)
	to := now.Add(24 * time.Hour)

	if v := r.URL.Query().Get("from"); v != "" {
		if t, err := time.Parse(time.RFC3339, v); err == nil {
			from = t
		} else if t, err := time.Parse("2006-01-02", v); err == nil {
			from = t
		}
	}
	if v := r.URL.Query().Get("to"); v != "" {
		if t, err := time.Parse(time.RFC3339, v); err == nil {
			to = t
		} else if t, err := time.Parse("2006-01-02", v); err == nil {
			to = t.Add(24 * time.Hour)
		}
	}

	report, err := s.analyticsRepo.GetReport(r.Context(), from, to)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal server error")
		return
	}

	type planRow struct {
		PlanID          string `json:"plan_id"`
		PlanName        string `json:"plan_name"`
		BillingInterval string `json:"billing_interval"`
		PriceKES        int64  `json:"price_kes"`
		Count           int    `json:"count"`
		RevenueKES      int64  `json:"revenue_kes"`
	}
	type dailyPoint struct {
		Day   string `json:"day"`
		Value int64  `json:"value"`
	}
	byPlan := make([]planRow, 0, len(report.ByPlan))
	for _, p := range report.ByPlan {
		byPlan = append(byPlan, planRow{p.PlanID, p.PlanName, p.BillingInterval, p.PriceKES, p.Count, p.RevenueKES})
	}
	revByDay := make([]dailyPoint, 0, len(report.RevenueByDay))
	for _, d := range report.RevenueByDay {
		revByDay = append(revByDay, dailyPoint{d.Day, d.Value})
	}
	newByDay := make([]dailyPoint, 0, len(report.NewSubsByDay))
	for _, d := range report.NewSubsByDay {
		newByDay = append(newByDay, dailyPoint{d.Day, d.Value})
	}

	writeJSON(w, http.StatusOK, map[string]any{
		"active_subs":         report.ActiveSubs,
		"trialing_subs":       report.TrialingSubs,
		"past_due_subs":       report.PastDueSubs,
		"cancelled_subs":      report.CancelledSubs,
		"expired_subs":        report.ExpiredSubs,
		"total_revenue_kes":   report.TotalRevenueKES,
		"new_subs_in_period":  report.NewSubsInPeriod,
		"cancelled_in_period": report.CancelledInPeriod,
		"by_plan":             byPlan,
		"revenue_by_day":      revByDay,
		"new_subs_by_day":     newByDay,
	})
}

func (s *Server) handleValidatePromo(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Code string `json:"code"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.Code == "" {
		writeError(w, http.StatusBadRequest, "code is required")
		return
	}
	p, err := s.promoRepo.Validate(r.Context(), body.Code)
	if err != nil {
		writeError(w, http.StatusUnprocessableEntity, err.Error())
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"id":           p.ID,
		"code":         p.Code,
		"description":  p.Description,
		"discount_pct": p.DiscountPct,
	})
}

func (s *Server) handleAdminListPromos(w http.ResponseWriter, r *http.Request) {
	promos, err := s.promoRepo.AdminList(r.Context())
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal server error")
		return
	}
	type row struct {
		ID          string  `json:"id"`
		Code        string  `json:"code"`
		Description string  `json:"description"`
		DiscountPct int     `json:"discount_pct"`
		MaxUses     int     `json:"max_uses"`
		Uses        int     `json:"uses"`
		ExpiresAt   *string `json:"expires_at"`
		IsActive    bool    `json:"is_active"`
		CreatedAt   string  `json:"created_at"`
	}
	out := make([]row, 0, len(promos))
	for _, p := range promos {
		var exp *string
		if p.ExpiresAt != nil {
			s := p.ExpiresAt.Format(time.RFC3339)
			exp = &s
		}
		out = append(out, row{p.ID, p.Code, p.Description, p.DiscountPct, p.MaxUses, p.Uses, exp, p.IsActive, p.CreatedAt.Format(time.RFC3339)})
	}
	writeJSON(w, http.StatusOK, map[string]any{"promo_codes": out})
}

func (s *Server) handleAdminCreatePromo(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Code        string `json:"code"`
		Description string `json:"description"`
		DiscountPct int    `json:"discount_pct"`
		MaxUses     int    `json:"max_uses"`
		ExpiresAt   string `json:"expires_at"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.Code == "" || body.DiscountPct < 1 {
		writeError(w, http.StatusBadRequest, "code and discount_pct (1-100) are required")
		return
	}
	var exp *time.Time
	if body.ExpiresAt != "" {
		if t, err := time.Parse(time.RFC3339, body.ExpiresAt); err == nil {
			exp = &t
		} else if t, err := time.Parse("2006-01-02", body.ExpiresAt); err == nil {
			exp = &t
		}
	}
	id := fmt.Sprintf("promo_%d", time.Now().UnixNano())
	if err := s.promoRepo.AdminCreate(r.Context(), id, body.Code, body.Description, body.DiscountPct, body.MaxUses, exp); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to create promo code")
		return
	}
	writeJSON(w, http.StatusCreated, map[string]string{"id": id})
}

func (s *Server) handleAdminDeactivatePromo(w http.ResponseWriter, r *http.Request) {
	if err := s.promoRepo.AdminDeactivate(r.Context(), chi.URLParam(r, "id")); err != nil {
		writeError(w, http.StatusInternalServerError, "internal server error")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleAdminGetSettings(w http.ResponseWriter, r *http.Request) {
	settings, err := s.settingsRepo.GetAll(r.Context())
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal server error")
		return
	}
	plans, err := s.planRepo.AdminListAll(r.Context())
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal server error")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"settings": settings, "plans": plans})
}

func (s *Server) handleAdminUpdateSettings(w http.ResponseWriter, r *http.Request) {
	var body map[string]string
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json")
		return
	}
	for k, v := range body {
		if err := s.settingsRepo.Set(r.Context(), k, v); err != nil {
			writeError(w, http.StatusInternalServerError, "failed to save "+k)
			return
		}
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleAdminListPlans(w http.ResponseWriter, r *http.Request) {
	plans, err := s.planRepo.AdminListAll(r.Context())
	if err != nil {
		writeError(w, http.StatusInternalServerError, "internal server error")
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"plans": plans})
}

func (s *Server) handleAdminUpdatePlan(w http.ResponseWriter, r *http.Request) {
	planID := chi.URLParam(r, "planID")
	var body struct {
		Name        string `json:"name"`
		Description string `json:"description"`
		PriceKES    int64  `json:"price_kes"`
		MaxSeats    int    `json:"max_seats"`
		IsActive    bool   `json:"is_active"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeError(w, http.StatusBadRequest, "invalid json")
		return
	}
	if err := s.planRepo.AdminUpdate(r.Context(), planID, body.Name, body.Description, body.PriceKES, body.MaxSeats, body.IsActive); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to update plan")
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// ── Helpers ───────────────────────────────────────────────────────────────────

func writeJSON(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(code)
	json.NewEncoder(w).Encode(v) //nolint:errcheck
}

func writeError(w http.ResponseWriter, code int, msg string) {
	writeJSON(w, code, map[string]string{"error": msg})
}
