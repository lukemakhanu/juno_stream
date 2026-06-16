package http

import (
	"encoding/json"
	"errors"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"

	"github.com/lukemakhanu/juno_stream/services/identity/application/command"
	"github.com/lukemakhanu/juno_stream/services/identity/application/query"
	domainuser "github.com/lukemakhanu/juno_stream/services/identity/domain/user"
	"github.com/lukemakhanu/juno_stream/services/identity/infrastructure/postgres"
	"github.com/lukemakhanu/juno_stream/services/identity/infrastructure/token"
)

const refreshCookie = "juno_refresh"

type Server struct {
	router          chi.Router
	register        *command.RegisterUserHandler
	login           *command.LoginUserHandler
	refresh         *command.RefreshTokenHandler
	logout          *command.LogoutUserHandler
	profile         *query.GetUserProfileHandler
	lookupUser      *query.LookupUserHandler
	forgotPassword  *command.ForgotPasswordHandler
	resetPassword   *command.ResetPasswordHandler
	updateProfile   *command.UpdateProfileHandler
	changePassword  *command.ChangePasswordHandler
	appURL          string
	jwt             *token.JWTService
	adminKey        string
	userRepo        *postgres.UserRepository
}

func NewServer(
	register        *command.RegisterUserHandler,
	login           *command.LoginUserHandler,
	refresh         *command.RefreshTokenHandler,
	logout          *command.LogoutUserHandler,
	profile         *query.GetUserProfileHandler,
	lookupUser      *query.LookupUserHandler,
	forgotPassword  *command.ForgotPasswordHandler,
	resetPassword   *command.ResetPasswordHandler,
	updateProfile   *command.UpdateProfileHandler,
	changePassword  *command.ChangePasswordHandler,
	appURL          string,
	jwt             *token.JWTService,
	adminKey        string,
	userRepo        *postgres.UserRepository,
) *Server {
	s := &Server{
		register:       register,
		login:          login,
		refresh:        refresh,
		logout:         logout,
		profile:        profile,
		lookupUser:     lookupUser,
		forgotPassword: forgotPassword,
		resetPassword:  resetPassword,
		updateProfile:  updateProfile,
		changePassword: changePassword,
		appURL:         appURL,
		jwt:            jwt,
		adminKey:       adminKey,
		userRepo:       userRepo,
	}
	s.routes()
	return s
}

func (s *Server) Handler() http.Handler { return s.router }

func (s *Server) routes() {
	r := chi.NewRouter()
	r.Use(middleware.RequestID)
	r.Use(middleware.RealIP)
	r.Use(middleware.Recoverer)
	r.Use(corsMiddleware)

	// Auth write endpoints — rate-limited to prevent brute-force and abuse.
	// login/register/reset: 10 req/min per IP (burst 5)
	// forgot-password:      3 req/min per IP (burst 2) — prevents email spam
	authRL   := RateLimit(10.0/60, 5)
	forgotRL := RateLimit(3.0/60, 2)

	r.With(authRL).Post("/auth/register", s.handleRegister)
	r.With(authRL).Post("/auth/login", s.handleLogin)
	r.Post("/auth/refresh", s.handleRefresh)
	r.Post("/auth/logout", s.handleLogout)
	r.Get("/auth/me", s.handleMe)
	r.Put("/auth/me", s.handleUpdateProfile)
	r.Put("/auth/me/password", s.handleChangePassword)
	r.Get("/auth/users/lookup", s.handleLookupUser)
	r.With(forgotRL).Post("/auth/forgot-password", s.handleForgotPassword)
	r.With(authRL).Post("/auth/reset-password", s.handleResetPassword)

	// Admin user management
	r.With(s.requireAdminKey).Get("/auth/admin/users", s.handleAdminListUsers)
	r.With(s.requireAdminKey).Put("/auth/admin/users/{userID}/status", s.handleAdminSetUserStatus)

	s.router = r
}

func (s *Server) requireAdminKey(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if s.adminKey != "" && r.Header.Get("X-Admin-Key") != s.adminKey {
			writeJSON(w, http.StatusUnauthorized, errBody("invalid admin key"))
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (s *Server) handleAdminListUsers(w http.ResponseWriter, r *http.Request) {
	limit := 50
	offset := 0
	if v := r.URL.Query().Get("limit"); v != "" {
		if n, err := strconv.Atoi(v); err == nil && n > 0 {
			limit = n
		}
	}
	if v := r.URL.Query().Get("offset"); v != "" {
		if n, err := strconv.Atoi(v); err == nil && n >= 0 {
			offset = n
		}
	}
	users, err := s.userRepo.ListAll(r.Context(), limit, offset)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, errBody("internal server error"))
		return
	}
	total, _ := s.userRepo.CountAll(r.Context())
	type userRow struct {
		ID        string `json:"id"`
		Email     string `json:"email"`
		FirstName string `json:"first_name"`
		LastName  string `json:"last_name"`
		Status    string `json:"status"`
		CreatedAt string `json:"created_at"`
	}
	out := make([]userRow, 0, len(users))
	for _, u := range users {
		out = append(out, userRow{
			ID:        u.ID().String(),
			Email:     u.Email().String(),
			FirstName: u.FirstName(),
			LastName:  u.LastName(),
			Status:    string(u.Status()),
			CreatedAt: u.CreatedAt().Format(time.RFC3339),
		})
	}
	writeJSON(w, http.StatusOK, map[string]any{"users": out, "total": total})
}

func (s *Server) handleAdminSetUserStatus(w http.ResponseWriter, r *http.Request) {
	userID := chi.URLParam(r, "userID")
	var body struct {
		Status string `json:"status"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeJSON(w, http.StatusBadRequest, errBody("invalid body"))
		return
	}
	status := domainuser.Status(body.Status)
	if status != domainuser.StatusActive && status != domainuser.StatusSuspended {
		writeJSON(w, http.StatusUnprocessableEntity, errBody("status must be 'active' or 'suspended'"))
		return
	}
	uid, err := domainuser.UserIDFrom(userID)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, errBody("invalid user id"))
		return
	}
	if err := s.userRepo.SetStatus(r.Context(), uid, status); err != nil {
		writeJSON(w, http.StatusInternalServerError, errBody("internal server error"))
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// ── Handlers ──────────────────────────────────────────────────────────────────

func (s *Server) handleRegister(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Email     string `json:"email"`
		Password  string `json:"password"`
		FirstName string `json:"first_name"`
		LastName  string `json:"last_name"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeJSON(w, http.StatusBadRequest, errBody("invalid request body"))
		return
	}
	result, err := s.register.Handle(r.Context(), command.RegisterUserCommand{
		Email:     body.Email,
		Password:  body.Password,
		FirstName: body.FirstName,
		LastName:  body.LastName,
	})
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, map[string]string{"user_id": result.UserID})
}

func (s *Server) handleLogin(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Email    string `json:"email"`
		Password string `json:"password"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeJSON(w, http.StatusBadRequest, errBody("invalid request body"))
		return
	}
	result, err := s.login.Handle(r.Context(), command.LoginUserCommand{
		Email:    body.Email,
		Password: body.Password,
	})
	if err != nil {
		writeError(w, err)
		return
	}

	setRefreshCookie(w, result.RefreshToken)
	writeJSON(w, http.StatusOK, map[string]any{
		"access_token": result.AccessToken,
		"user_id":      result.UserID,
	})
}

func (s *Server) handleRefresh(w http.ResponseWriter, r *http.Request) {
	refreshToken := refreshTokenFromRequest(r)
	if refreshToken == "" {
		writeJSON(w, http.StatusUnauthorized, errBody("missing refresh token"))
		return
	}
	result, err := s.refresh.Handle(r.Context(), command.RefreshTokenCommand{
		RefreshToken: refreshToken,
	})
	if err != nil {
		writeError(w, err)
		return
	}
	setRefreshCookie(w, result.RefreshToken)
	writeJSON(w, http.StatusOK, map[string]string{"access_token": result.AccessToken})
}

func (s *Server) handleLogout(w http.ResponseWriter, r *http.Request) {
	refreshToken := refreshTokenFromRequest(r)
	if refreshToken == "" {
		w.WriteHeader(http.StatusNoContent)
		return
	}
	_ = s.logout.Handle(r.Context(), command.LogoutUserCommand{RefreshToken: refreshToken})
	clearRefreshCookie(w)
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleMe(w http.ResponseWriter, r *http.Request) {
	userID := bearerUserID(r, s.jwt)
	if userID == "" {
		writeJSON(w, http.StatusUnauthorized, errBody("unauthorized"))
		return
	}
	result, err := s.profile.Handle(r.Context(), query.GetUserProfileQuery{UserID: userID})
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, result)
}

func (s *Server) handleUpdateProfile(w http.ResponseWriter, r *http.Request) {
	userID := bearerUserID(r, s.jwt)
	if userID == "" {
		writeJSON(w, http.StatusUnauthorized, errBody("unauthorized"))
		return
	}
	var body struct {
		FirstName string `json:"first_name"`
		LastName  string `json:"last_name"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeJSON(w, http.StatusBadRequest, errBody("invalid request body"))
		return
	}
	if err := s.updateProfile.Handle(r.Context(), command.UpdateProfileCommand{
		UserID: userID, FirstName: body.FirstName, LastName: body.LastName,
	}); err != nil {
		writeError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleChangePassword(w http.ResponseWriter, r *http.Request) {
	userID := bearerUserID(r, s.jwt)
	if userID == "" {
		writeJSON(w, http.StatusUnauthorized, errBody("unauthorized"))
		return
	}
	var body struct {
		CurrentPassword string `json:"current_password"`
		NewPassword     string `json:"new_password"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeJSON(w, http.StatusBadRequest, errBody("invalid request body"))
		return
	}
	if err := s.changePassword.Handle(r.Context(), command.ChangePasswordCommand{
		UserID: userID, CurrentPassword: body.CurrentPassword, NewPassword: body.NewPassword,
	}); err != nil {
		writeError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleForgotPassword(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Email string `json:"email"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeJSON(w, http.StatusBadRequest, errBody("invalid request body"))
		return
	}
	_ = s.forgotPassword.Handle(r.Context(), command.ForgotPasswordCommand{
		Email:  body.Email,
		AppURL: s.appURL,
	})
	// Always 204 — never reveal whether the email exists
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleResetPassword(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Token    string `json:"token"`
		Password string `json:"password"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeJSON(w, http.StatusBadRequest, errBody("invalid request body"))
		return
	}
	if err := s.resetPassword.Handle(r.Context(), command.ResetPasswordCommand{
		Token:    body.Token,
		Password: body.Password,
	}); err != nil {
		writeJSON(w, http.StatusUnprocessableEntity, errBody(err.Error()))
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleLookupUser(w http.ResponseWriter, r *http.Request) {
	userID := bearerUserID(r, s.jwt)
	if userID == "" {
		writeJSON(w, http.StatusUnauthorized, errBody("unauthorized"))
		return
	}
	email := r.URL.Query().Get("email")
	if email == "" {
		writeJSON(w, http.StatusBadRequest, errBody("email is required"))
		return
	}
	result, err := s.lookupUser.Handle(r.Context(), query.LookupUserQuery{Email: email})
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, result)
}

// ── Helpers ───────────────────────────────────────────────────────────────────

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

func setRefreshCookie(w http.ResponseWriter, token string) {
	http.SetCookie(w, &http.Cookie{
		Name:     refreshCookie,
		Value:    token,
		Path:     "/auth",
		HttpOnly: true,
		Secure:   false, // set to true in production (HTTPS)
		SameSite: http.SameSiteLaxMode,
		MaxAge:   int((30 * 24 * time.Hour).Seconds()),
	})
}

func clearRefreshCookie(w http.ResponseWriter) {
	http.SetCookie(w, &http.Cookie{
		Name:     refreshCookie,
		Value:    "",
		Path:     "/auth",
		HttpOnly: true,
		MaxAge:   -1,
	})
}

func refreshTokenFromRequest(r *http.Request) string {
	if c, err := r.Cookie(refreshCookie); err == nil {
		return c.Value
	}
	// fallback: body field
	var body struct{ RefreshToken string `json:"refresh_token"` }
	_ = json.NewDecoder(r.Body).Decode(&body)
	return body.RefreshToken
}

func bearerUserID(r *http.Request, jwt *token.JWTService) string {
	auth := r.Header.Get("Authorization")
	if !strings.HasPrefix(auth, "Bearer ") {
		return ""
	}
	userID, _, err := jwt.Verify(strings.TrimPrefix(auth, "Bearer "))
	if err != nil {
		return ""
	}
	return userID
}

func writeJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(body)
}

func errBody(msg string) map[string]string { return map[string]string{"error": msg} }

func writeError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, domainuser.ErrEmailAlreadyExists):
		writeJSON(w, http.StatusConflict, errBody("email already registered"))
	case errors.Is(err, domainuser.ErrInvalidCredentials), errors.Is(err, domainuser.ErrUserNotActive):
		writeJSON(w, http.StatusUnauthorized, errBody("invalid email or password"))
	case errors.Is(err, domainuser.ErrNotFound):
		writeJSON(w, http.StatusNotFound, errBody("not found"))
	case errors.Is(err, domainuser.ErrInvalidEmail):
		writeJSON(w, http.StatusUnprocessableEntity, errBody("invalid email address"))
	case errors.Is(err, domainuser.ErrPasswordTooShort):
		writeJSON(w, http.StatusUnprocessableEntity, errBody("password must be at least 8 characters"))
	case errors.Is(err, domainuser.ErrInvalidName):
		writeJSON(w, http.StatusUnprocessableEntity, errBody("first and last name are required"))
	default:
		writeJSON(w, http.StatusInternalServerError, errBody("internal server error"))
	}
}
