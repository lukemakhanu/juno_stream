package http

import (
	"encoding/json"
	"fmt"
	"net/http"
	"strings"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"

	"github.com/lukemakhanu/juno_stream/services/subscription/application/command"
	"github.com/lukemakhanu/juno_stream/services/subscription/application/query"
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

	jwt TokenVerifier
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

// ── Helpers ───────────────────────────────────────────────────────────────────

func writeJSON(w http.ResponseWriter, code int, v any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(code)
	json.NewEncoder(w).Encode(v) //nolint:errcheck
}

func writeError(w http.ResponseWriter, code int, msg string) {
	writeJSON(w, code, map[string]string{"error": msg})
}
