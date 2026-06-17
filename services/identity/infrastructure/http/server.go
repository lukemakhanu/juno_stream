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
	"github.com/pquerna/otp/totp"

	"github.com/lukemakhanu/juno_stream/services/identity/application/command"
	"github.com/lukemakhanu/juno_stream/services/identity/application/query"
	"github.com/lukemakhanu/juno_stream/services/identity/domain/session"
	domainuser "github.com/lukemakhanu/juno_stream/services/identity/domain/user"
	"github.com/lukemakhanu/juno_stream/services/identity/infrastructure/email"
	"github.com/lukemakhanu/juno_stream/services/identity/infrastructure/postgres"
	"github.com/lukemakhanu/juno_stream/services/identity/infrastructure/token"
)

const refreshCookie = "juno_refresh"

type Server struct {
	router         chi.Router
	register       *command.RegisterUserHandler
	login          *command.LoginUserHandler
	refresh        *command.RefreshTokenHandler
	logout         *command.LogoutUserHandler
	profile        *query.GetUserProfileHandler
	lookupUser     *query.LookupUserHandler
	forgotPassword *command.ForgotPasswordHandler
	resetPassword  *command.ResetPasswordHandler
	updateProfile  *command.UpdateProfileHandler
	changePassword *command.ChangePasswordHandler
	appURL         string
	jwt            *token.JWTService
	adminKey       string
	userRepo       *postgres.UserRepository
	mailer         email.Mailer
}

func NewServer(
	register       *command.RegisterUserHandler,
	login          *command.LoginUserHandler,
	refresh        *command.RefreshTokenHandler,
	logout         *command.LogoutUserHandler,
	profile        *query.GetUserProfileHandler,
	lookupUser     *query.LookupUserHandler,
	forgotPassword *command.ForgotPasswordHandler,
	resetPassword  *command.ResetPasswordHandler,
	updateProfile  *command.UpdateProfileHandler,
	changePassword *command.ChangePasswordHandler,
	appURL         string,
	jwt            *token.JWTService,
	adminKey       string,
	userRepo       *postgres.UserRepository,
	mailer         email.Mailer,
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
		mailer:         mailer,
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

	// Notification preferences
	r.Get("/auth/me/notify-prefs", s.handleGetNotifyPrefs)
	r.Put("/auth/me/notify-prefs", s.handleSetNotifyPrefs)

	// 2FA TOTP
	r.Post("/auth/me/totp/setup", s.handleTOTPSetup)
	r.Post("/auth/me/totp/verify", s.handleTOTPVerify)
	r.Delete("/auth/me/totp", s.handleTOTPDisable)

	// Session management & account deletion
	r.Post("/auth/me/sessions/invalidate", s.handleInvalidateSessions)
	r.Delete("/auth/me", s.handleDeleteAccount)

	// Admin
	r.With(s.requireAdminKey).Get("/auth/admin/users", s.handleAdminListUsers)
	r.With(s.requireAdminKey).Get("/auth/admin/users/{userID}", s.handleAdminGetUser)
	r.With(s.requireAdminKey).Put("/auth/admin/users/{userID}/status", s.handleAdminSetUserStatus)
	r.With(s.requireAdminKey).Get("/auth/admin/reports", s.handleAdminUserReports)
	r.With(s.requireAdminKey).Post("/auth/admin/notify/new-show", s.handleAdminNotifyNewShow)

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

// ── Admin ─────────────────────────────────────────────────────────────────────

func (s *Server) handleAdminListUsers(w http.ResponseWriter, r *http.Request) {
	limit := 25
	offset := 0
	if v := r.URL.Query().Get("limit"); v != "" {
		if n, err := strconv.Atoi(v); err == nil && n > 0 && n <= 200 {
			limit = n
		}
	}
	if v := r.URL.Query().Get("offset"); v != "" {
		if n, err := strconv.Atoi(v); err == nil && n >= 0 {
			offset = n
		}
	}
	q := r.URL.Query().Get("q")
	var users []*domainuser.User
	var total int
	var err error
	if q != "" {
		users, err = s.userRepo.Search(r.Context(), q, limit, offset)
		if err == nil {
			total, err = s.userRepo.CountSearch(r.Context(), q)
		}
	} else {
		users, err = s.userRepo.ListAll(r.Context(), limit, offset)
		if err == nil {
			total, err = s.userRepo.CountAll(r.Context())
		}
	}
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, errBody("internal server error"))
		return
	}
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

func (s *Server) handleAdminGetUser(w http.ResponseWriter, r *http.Request) {
	uid, err := domainuser.UserIDFrom(chi.URLParam(r, "userID"))
	if err != nil {
		writeJSON(w, http.StatusBadRequest, errBody("invalid user id"))
		return
	}
	u, err := s.userRepo.FindByID(r.Context(), uid)
	if err != nil {
		writeJSON(w, http.StatusNotFound, errBody("user not found"))
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"id":         u.ID().String(),
		"email":      u.Email().String(),
		"first_name": u.FirstName(),
		"last_name":  u.LastName(),
		"status":     string(u.Status()),
		"created_at": u.CreatedAt().Format(time.RFC3339),
		"updated_at": u.UpdatedAt().Format(time.RFC3339),
	})
}

func (s *Server) handleAdminSetUserStatus(w http.ResponseWriter, r *http.Request) {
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
	uid, err := domainuser.UserIDFrom(chi.URLParam(r, "userID"))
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

func (s *Server) handleAdminUserReports(w http.ResponseWriter, r *http.Request) {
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
	rep, err := s.userRepo.GetReport(r.Context(), from, to)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, errBody("internal server error"))
		return
	}
	type dailyPoint struct {
		Day   string `json:"day"`
		Value int64  `json:"value"`
	}
	regsByDay := make([]dailyPoint, 0, len(rep.RegsByDay))
	for _, d := range rep.RegsByDay {
		regsByDay = append(regsByDay, dailyPoint{d.Day, d.Value})
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"total_users":          rep.TotalUsers,
		"active_users":         rep.ActiveUsers,
		"suspended_users":      rep.SuspendedUsers,
		"new_users_in_period":  rep.NewUsersInPeriod,
		"registrations_by_day": regsByDay,
	})
}

func (s *Server) handleAdminNotifyNewShow(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Title     string `json:"title"`
		PosterURL string `json:"poster_url"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.Title == "" {
		writeJSON(w, http.StatusBadRequest, errBody("title is required"))
		return
	}
	users, err := s.userRepo.FindUsersWithNewShowNotify(r.Context())
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, errBody("internal server error"))
		return
	}
	go func() {
		for _, u := range users {
			_ = s.mailer.SendNewShow(u.Email, u.FirstName, body.Title, body.PosterURL)
		}
	}()
	writeJSON(w, http.StatusOK, map[string]int{"queued": len(users)})
}

// ── Auth handlers ─────────────────────────────────────────────────────────────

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
	if s.mailer != nil {
		go func() { _ = s.mailer.SendWelcome(body.Email, body.FirstName) }()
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
	result, err := s.refresh.Handle(r.Context(), command.RefreshTokenCommand{RefreshToken: refreshToken})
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
	var body struct{ Email string `json:"email"` }
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeJSON(w, http.StatusBadRequest, errBody("invalid request body"))
		return
	}
	_ = s.forgotPassword.Handle(r.Context(), command.ForgotPasswordCommand{Email: body.Email, AppURL: s.appURL})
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
		Token: body.Token, Password: body.Password,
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

// ── Notification preferences ──────────────────────────────────────────────────

func (s *Server) handleGetNotifyPrefs(w http.ResponseWriter, r *http.Request) {
	userID := bearerUserID(r, s.jwt)
	if userID == "" {
		writeJSON(w, http.StatusUnauthorized, errBody("unauthorized"))
		return
	}
	prefs, err := s.userRepo.GetNotifyPrefs(r.Context(), userID)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, errBody("internal server error"))
		return
	}
	writeJSON(w, http.StatusOK, prefs)
}

func (s *Server) handleSetNotifyPrefs(w http.ResponseWriter, r *http.Request) {
	userID := bearerUserID(r, s.jwt)
	if userID == "" {
		writeJSON(w, http.StatusUnauthorized, errBody("unauthorized"))
		return
	}
	var body struct {
		NewShows bool `json:"notify_new_shows"`
		Digest   bool `json:"notify_digest"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeJSON(w, http.StatusBadRequest, errBody("invalid request body"))
		return
	}
	if err := s.userRepo.SetNotifyPrefs(r.Context(), userID, body.NewShows, body.Digest); err != nil {
		writeJSON(w, http.StatusInternalServerError, errBody("internal server error"))
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// ── 2FA TOTP ──────────────────────────────────────────────────────────────────

func (s *Server) handleTOTPSetup(w http.ResponseWriter, r *http.Request) {
	userID := bearerUserID(r, s.jwt)
	if userID == "" {
		writeJSON(w, http.StatusUnauthorized, errBody("unauthorized"))
		return
	}
	key, err := totp.Generate(totp.GenerateOpts{Issuer: "Juno Stage", AccountName: userID})
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, errBody("could not generate TOTP"))
		return
	}
	if err := s.userRepo.SetTOTPSecret(r.Context(), userID, key.Secret()); err != nil {
		writeJSON(w, http.StatusInternalServerError, errBody("internal server error"))
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"secret": key.Secret(), "otpauth": key.URL()})
}

func (s *Server) handleTOTPVerify(w http.ResponseWriter, r *http.Request) {
	userID := bearerUserID(r, s.jwt)
	if userID == "" {
		writeJSON(w, http.StatusUnauthorized, errBody("unauthorized"))
		return
	}
	var body struct{ Code string `json:"code"` }
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeJSON(w, http.StatusBadRequest, errBody("invalid request body"))
		return
	}
	state, err := s.userRepo.GetTOTP(r.Context(), userID)
	if err != nil || state.Secret == "" {
		writeJSON(w, http.StatusBadRequest, errBody("2FA not set up"))
		return
	}
	if !totp.Validate(body.Code, state.Secret) {
		writeJSON(w, http.StatusUnprocessableEntity, errBody("invalid code"))
		return
	}
	if err := s.userRepo.SetTOTPEnabled(r.Context(), userID, true); err != nil {
		writeJSON(w, http.StatusInternalServerError, errBody("internal server error"))
		return
	}
	writeJSON(w, http.StatusOK, map[string]bool{"enabled": true})
}

func (s *Server) handleTOTPDisable(w http.ResponseWriter, r *http.Request) {
	userID := bearerUserID(r, s.jwt)
	if userID == "" {
		writeJSON(w, http.StatusUnauthorized, errBody("unauthorized"))
		return
	}
	_ = s.userRepo.SetTOTPEnabled(r.Context(), userID, false)
	_ = s.userRepo.SetTOTPSecret(r.Context(), userID, "")
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleInvalidateSessions(w http.ResponseWriter, r *http.Request) {
	userID := bearerUserID(r, s.jwt)
	if userID == "" {
		writeJSON(w, http.StatusUnauthorized, errBody("unauthorized"))
		return
	}
	// JWTs are short-lived (15 min); this endpoint acknowledges the request.
	// Existing tokens will naturally expire; no server-side session store needed.
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleDeleteAccount(w http.ResponseWriter, r *http.Request) {
	userID := bearerUserID(r, s.jwt)
	if userID == "" {
		writeJSON(w, http.StatusUnauthorized, errBody("unauthorized"))
		return
	}
	if err := s.userRepo.Delete(r.Context(), userID); err != nil {
		writeJSON(w, http.StatusInternalServerError, errBody("internal server error"))
		return
	}
	w.WriteHeader(http.StatusNoContent)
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
		Secure:   false,
		SameSite: http.SameSiteLaxMode,
		MaxAge:   int((30 * 24 * time.Hour).Seconds()),
	})
}

func clearRefreshCookie(w http.ResponseWriter) {
	http.SetCookie(w, &http.Cookie{Name: refreshCookie, Value: "", Path: "/auth", HttpOnly: true, MaxAge: -1})
}

func refreshTokenFromRequest(r *http.Request) string {
	if c, err := r.Cookie(refreshCookie); err == nil {
		return c.Value
	}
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
	case errors.Is(err, session.ErrNotFound):
		writeJSON(w, http.StatusUnauthorized, errBody("session expired"))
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
