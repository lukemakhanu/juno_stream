package http

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strconv"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/go-chi/chi/v5/middleware"
	"github.com/google/uuid"

	"github.com/lukemakhanu/juno_stream/services/content/application/command"
	"github.com/lukemakhanu/juno_stream/services/content/application/query"
	"github.com/lukemakhanu/juno_stream/services/content/domain/show"
	"github.com/lukemakhanu/juno_stream/services/content/infrastructure/postgres"
	"github.com/lukemakhanu/juno_stream/services/content/infrastructure/sse"
	sharederrs "github.com/lukemakhanu/juno_stream/internal/shared/errors"
)

// TokenVerifier checks a Bearer token and returns the user ID and subscription status.
type TokenVerifier interface {
	Verify(token string) (userID string, subscribed bool, err error)
}

type Server struct {
	router        chi.Router
	adminKey      string
	jwt           TokenVerifier
	watchProgress *postgres.WatchProgressRepository
	watchlist     *postgres.WatchlistRepository
	userLists     *postgres.UserListRepository
	analytics     *postgres.AnalyticsRepository
	ratings       *postgres.RatingRepository
	captions      *postgres.CaptionRepository
	profiles      *postgres.ProfileRepository
	discussions   *postgres.DiscussionRepository
	showRepo      *postgres.ShowRepository

	// Notification infrastructure
	hub    *sse.Hub
	notify func(context.Context, sse.ContentEvent)

	createShow       *command.CreateShowHandler
	publishShow      *command.PublishShowHandler
	setMedia         *command.SetShowMediaHandler
	updateShow       *command.UpdateShowHandler
	addEpisode       *command.AddEpisodeHandler
	markEpisodeReady *command.MarkEpisodeReadyHandler
	updateEpisode    *command.UpdateEpisodeHandler

	getShow      *query.GetShowHandler
	getEpisode   *query.GetEpisodeHandler
	listShows    *query.ListShowsHandler
	listFeatured *query.ListFeaturedHandler
	searchShows  *query.SearchShowsHandler
	listAll      *query.ListAllShowsHandler
	findSimilar  *query.FindSimilarHandler
}

func NewServer(
	adminKey string,
	jwt TokenVerifier,
	watchProgress *postgres.WatchProgressRepository,
	watchlist *postgres.WatchlistRepository,
	userLists *postgres.UserListRepository,
	analytics *postgres.AnalyticsRepository,
	ratings *postgres.RatingRepository,
	captions    *postgres.CaptionRepository,
	profiles    *postgres.ProfileRepository,
	discussions *postgres.DiscussionRepository,
	showRepo    *postgres.ShowRepository,
	hub *sse.Hub,
	notify func(context.Context, sse.ContentEvent),
	createShow *command.CreateShowHandler,
	publishShow *command.PublishShowHandler,
	setMedia *command.SetShowMediaHandler,
	addEpisode *command.AddEpisodeHandler,
	markEpisodeReady *command.MarkEpisodeReadyHandler,
	updateShow *command.UpdateShowHandler,
	updateEpisode *command.UpdateEpisodeHandler,
	getShow *query.GetShowHandler,
	getEpisode *query.GetEpisodeHandler,
	listShows *query.ListShowsHandler,
	listFeatured *query.ListFeaturedHandler,
	searchShows *query.SearchShowsHandler,
	listAll *query.ListAllShowsHandler,
	findSimilar *query.FindSimilarHandler,
) *Server {
	s := &Server{
		adminKey:         adminKey,
		jwt:              jwt,
		watchProgress:    watchProgress,
		watchlist:        watchlist,
		userLists:        userLists,
		analytics:        analytics,
		ratings:          ratings,
		captions:         captions,
		profiles:         profiles,
		discussions:      discussions,
		showRepo:         showRepo,
		hub:              hub,
		notify:           notify,
		createShow:       createShow,
		publishShow:      publishShow,
		setMedia:         setMedia,
		updateShow:       updateShow,
		addEpisode:       addEpisode,
		markEpisodeReady: markEpisodeReady,
		updateEpisode:    updateEpisode,
		getShow:          getShow,
		getEpisode:       getEpisode,
		listShows:        listShows,
		listFeatured:     listFeatured,
		searchShows:      searchShows,
		listAll:          listAll,
		findSimilar:      findSimilar,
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

	r.Route("/v1", func(r chi.Router) {
		// Public catalogue
		r.Get("/shows", s.handleListShows)
		r.Get("/shows/featured", s.handleListFeatured)
		r.Get("/shows/trending", s.handleTrendingShows)
		r.Get("/shows/search", s.handleSearchShows)
		r.Get("/shows/{showID}", s.handleGetShow)

		// SSE — public, long-lived connection
		r.Get("/notifications/stream", s.handleSSE)

		// Similar shows — public
		r.Get("/shows/{showID}/similar", s.handleSimilarShows)

		// Ratings — GET public, POST requires JWT
		r.Get("/shows/{showID}/rating", s.handleGetRating)
		r.Get("/shows/{showID}/reviews", s.handleListReviews)
		r.Group(func(r chi.Router) {
			r.Use(s.requireJWT)
			r.Post("/shows/{showID}/rate", s.handleRateShow)
		})

		// Logged-in users (any subscription status) — watchlist + history + collections
		r.Group(func(r chi.Router) {
			r.Use(s.requireJWT)
			r.Post("/watchlist/{showID}", s.handleWatchlistAdd)
			r.Delete("/watchlist/{showID}", s.handleWatchlistRemove)
			r.Get("/watchlist", s.handleWatchlistList)
			r.Get("/watchlist/{showID}", s.handleWatchlistCheck)
			r.Get("/watch-progress", s.handleListProgress)

			// Collections (user lists)
			r.Get("/lists", s.handleListUserLists)
			r.Post("/lists", s.handleCreateList)
			r.Delete("/lists/{listID}", s.handleDeleteList)
			r.Get("/lists/{listID}/items", s.handleGetListItems)
			r.Post("/lists/{listID}/items/{showID}", s.handleAddListItem)
			r.Delete("/lists/{listID}/items/{showID}", s.handleRemoveListItem)
			r.Get("/shows/{showID}/in-lists", s.handleShowInLists)
		})

		// Episode comments — GET is public, POST/DELETE/flag require JWT
		r.Get("/episodes/{episodeID}/comments", s.handleListComments)
		r.Group(func(r chi.Router) {
			r.Use(s.requireJWT)
			r.Post("/episodes/{episodeID}/comments", s.handlePostComment)
			r.Delete("/comments/{id}", s.handleDeleteUserComment)
			r.Post("/comments/{id}/flag", s.handleFlagComment)
		})

		// Captions — GET public, POST/DELETE admin only
		r.Get("/episodes/{episodeID}/captions", s.handleListCaptions)

		// Profiles — JWT required
		r.Group(func(r chi.Router) {
			r.Use(s.requireJWT)
			r.Get("/profiles", s.handleListProfiles)
			r.Post("/profiles", s.handleCreateProfile)
			r.Delete("/profiles/{profileID}", s.handleDeleteProfile)
			r.Put("/profiles/{profileID}/parental-controls", s.handleSetParentalControls)
			r.Post("/profiles/{profileID}/verify-pin", s.handleVerifyPIN)
		})

		// Active subscribers only — video access and progress writes
		r.Group(func(r chi.Router) {
			r.Use(s.requireJWT)
			r.Use(s.requireSubscription)
			r.Get("/episodes/{episodeID}", s.handleGetEpisode)
			r.Put("/watch-progress/{episodeID}", s.handleSaveProgress)
		})

		// Admin write endpoints
		r.Group(func(r chi.Router) {
			r.Use(s.requireAdminKey)
			r.Get("/admin/shows", s.handleListAllShows)
			r.Get("/admin/analytics", s.handleAnalytics)
			r.Get("/admin/comments", s.handleAdminListComments)
			r.Delete("/admin/comments/{id}", s.handleAdminDeleteComment)
			r.Put("/admin/comments/{id}/moderate", s.handleAdminModerateComment)
			r.Post("/admin/broadcast", s.handleAdminBroadcast)
			r.Get("/admin/shows/scheduled", s.handleAdminScheduledShows)
			r.Put("/admin/shows/{showID}/schedule", s.handleAdminScheduleShow)
			r.Post("/shows", s.handleCreateShow)
			r.Put("/shows/{showID}/media", s.handleSetMedia)
			r.Post("/shows/{showID}/publish", s.handlePublishShow)
			r.Post("/shows/{showID}/feature", s.handleFeatureShow)
			r.Post("/shows/{showID}/unfeature", s.handleUnfeatureShow)
			r.Post("/shows/{showID}/episodes", s.handleAddEpisode)
			r.Post("/episodes/{episodeID}/ready", s.handleMarkEpisodeReady)
			r.Put("/shows/{showID}", s.handleUpdateShow)
			r.Put("/episodes/{episodeID}", s.handleUpdateEpisode)
			r.Post("/episodes/{episodeID}/captions", s.handleCreateCaption)
			r.Delete("/captions/{captionID}", s.handleDeleteCaption)
		})
	})

	s.router = r
}

// ── Middleware ────────────────────────────────────────────────────────────────

func (s *Server) requireJWT(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if s.jwt == nil {
			r.Header.Set("X-Subscribed", "1") // dev mode: treat all as subscribed
			next.ServeHTTP(w, r)
			return
		}
		auth := r.Header.Get("Authorization")
		if len(auth) < 8 || auth[:7] != "Bearer " {
			writeJSON(w, http.StatusUnauthorized, errBody("missing token"))
			return
		}
		userID, subscribed, err := s.jwt.Verify(auth[7:])
		if err != nil {
			writeJSON(w, http.StatusUnauthorized, errBody("invalid token"))
			return
		}
		r.Header.Set("X-User-ID", userID)
		if subscribed {
			r.Header.Set("X-Subscribed", "1")
		}
		next.ServeHTTP(w, r)
	})
}

func (s *Server) requireSubscription(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("X-Subscribed") != "1" {
			writeJSON(w, http.StatusForbidden, map[string]string{"error": "subscription_required"})
			return
		}
		next.ServeHTTP(w, r)
	})
}

func (s *Server) requireAdminKey(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if s.adminKey == "" {
			next.ServeHTTP(w, r)
			return
		}
		if r.Header.Get("X-Admin-Key") != s.adminKey {
			writeJSON(w, http.StatusUnauthorized, errBody("invalid admin key"))
			return
		}
		next.ServeHTTP(w, r)
	})
}

// ── SSE handler ───────────────────────────────────────────────────────────────

func (s *Server) handleSSE(w http.ResponseWriter, r *http.Request) {
	flusher, ok := w.(http.Flusher)
	if !ok {
		writeJSON(w, http.StatusInternalServerError, errBody("streaming not supported"))
		return
	}

	// Disable the per-connection write deadline so the SSE stream stays open
	// indefinitely. The server WriteTimeout applies to normal responses; SSE
	// connections intentionally live much longer.
	if rc, ok := w.(interface {
		SetWriteDeadline(time.Time) error
	}); ok {
		_ = rc.SetWriteDeadline(time.Time{})
	}

	w.Header().Set("Content-Type", "text/event-stream")
	w.Header().Set("Cache-Control", "no-cache")
	w.Header().Set("Connection", "keep-alive")
	w.Header().Set("X-Accel-Buffering", "no") // disable nginx buffering

	ch, unsub := s.hub.Subscribe()
	defer unsub()

	// Confirm connection
	fmt.Fprintf(w, ": connected\n\n")
	flusher.Flush()

	// Keepalive every 20 s prevents proxy/load-balancer idle timeouts
	ticker := time.NewTicker(20 * time.Second)
	defer ticker.Stop()

	for {
		select {
		case event := <-ch:
			fmt.Fprintf(w, "data: %s\n\n", event.JSON())
			flusher.Flush()
		case <-ticker.C:
			fmt.Fprintf(w, ": keepalive\n\n")
			flusher.Flush()
		case <-r.Context().Done():
			return
		}
	}
}

// ── Catalogue handlers ────────────────────────────────────────────────────────

func (s *Server) handleListAllShows(w http.ResponseWriter, r *http.Request) {
	shows, err := s.listAll.Handle(r.Context())
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"shows": shows})
}

func (s *Server) handleListShows(w http.ResponseWriter, r *http.Request) {
	q := query.ListShowsQuery{
		Genre:     r.URL.Query().Get("genre"),
		ShowType:  r.URL.Query().Get("type"),
		AgeRating: r.URL.Query().Get("age_rating"),
		YearFrom:  intParam(r, "year_from", 0),
		YearTo:    intParam(r, "year_to", 0),
		Limit:     intParam(r, "limit", 20),
		Offset:    intParam(r, "offset", 0),
	}
	shows, err := s.listShows.Handle(r.Context(), q)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"shows": shows})
}

func (s *Server) handleListFeatured(w http.ResponseWriter, r *http.Request) {
	shows, err := s.listFeatured.Handle(r.Context())
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"shows": shows})
}

func (s *Server) handleSearchShows(w http.ResponseWriter, r *http.Request) {
	q := query.SearchShowsQuery{
		Query: r.URL.Query().Get("q"),
		Limit: intParam(r, "limit", 20),
	}
	if q.Query == "" {
		writeJSON(w, http.StatusOK, map[string]any{"shows": []any{}})
		return
	}
	shows, err := s.searchShows.Handle(r.Context(), q)
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"shows": shows})
}

func (s *Server) handleGetShow(w http.ResponseWriter, r *http.Request) {
	detail, err := s.getShow.Handle(r.Context(), query.GetShowQuery{ShowID: chi.URLParam(r, "showID")})
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, detail)
}

// ── Watch progress ────────────────────────────────────────────────────────────

func (s *Server) handleSaveProgress(w http.ResponseWriter, r *http.Request) {
	userID := r.Header.Get("X-User-ID")
	var body struct {
		PositionSecs int  `json:"position_secs"`
		DurationSecs int  `json:"duration_secs"`
		Completed    bool `json:"completed"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeJSON(w, http.StatusBadRequest, errBody("invalid request body"))
		return
	}
	if err := s.watchProgress.Upsert(r.Context(), userID, chi.URLParam(r, "episodeID"), body.PositionSecs, body.DurationSecs, body.Completed); err != nil {
		writeJSON(w, http.StatusInternalServerError, errBody("internal server error"))
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleListProgress(w http.ResponseWriter, r *http.Request) {
	userID := r.Header.Get("X-User-ID")
	limit := intParam(r, "limit", 20)
	if limit > 200 {
		limit = 200
	}
	var rows []postgres.WatchProgressRow
	var err error
	if r.URL.Query().Get("all") == "true" {
		rows, err = s.watchProgress.ListAllForUser(r.Context(), userID, limit)
	} else {
		rows, err = s.watchProgress.ListForUser(r.Context(), userID, limit)
	}
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, errBody("internal server error"))
		return
	}
	type item struct {
		EpisodeID    string `json:"EpisodeID"`
		ShowID       string `json:"ShowID"`
		ShowTitle    string `json:"ShowTitle"`
		EpisodeTitle string `json:"EpisodeTitle"`
		SeasonNumber int    `json:"SeasonNumber"`
		EpisodeNum   int    `json:"EpisodeNum"`
		ThumbnailURL string `json:"ThumbnailURL"`
		PositionSecs int    `json:"PositionSecs"`
		DurationSecs int    `json:"DurationSecs"`
		ProgressPct  int    `json:"ProgressPct"`
	}
	items := make([]item, 0, len(rows))
	for _, row := range rows {
		pct := 0
		if row.DurationSecs > 0 {
			pct = row.PositionSecs * 100 / row.DurationSecs
		}
		items = append(items, item{
			EpisodeID: row.EpisodeID, ShowID: row.ShowID,
			ShowTitle: row.ShowTitle, EpisodeTitle: row.EpisodeTitle,
			SeasonNumber: row.SeasonNumber, EpisodeNum: row.EpisodeNum,
			ThumbnailURL: row.ThumbnailURL,
			PositionSecs: row.PositionSecs, DurationSecs: row.DurationSecs,
			ProgressPct: pct,
		})
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
}

func (s *Server) handleGetEpisode(w http.ResponseWriter, r *http.Request) {
	detail, err := s.getEpisode.Handle(r.Context(), query.GetEpisodeQuery{EpisodeID: chi.URLParam(r, "episodeID")})
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, detail)
}

// ── Admin handlers ────────────────────────────────────────────────────────────

func (s *Server) handleCreateShow(w http.ResponseWriter, r *http.Request) {
	var body struct {
		ShowType    string   `json:"show_type"`
		Title       string   `json:"title"`
		Tagline     string   `json:"tagline"`
		Description string   `json:"description"`
		Genres      []string `json:"genres"`
		Year        int      `json:"year"`
		AgeRating   string   `json:"age_rating"`
		Director    string   `json:"director"`
		Cast        []string `json:"cast"`
		PosterURL   string   `json:"poster_url"`
		BannerURL   string   `json:"banner_url"`
		TrailerURL  string   `json:"trailer_url"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeJSON(w, http.StatusBadRequest, errBody("invalid request body"))
		return
	}
	result, err := s.createShow.Handle(r.Context(), command.CreateShowCommand{
		ShowType: body.ShowType,
		Title: body.Title, Tagline: body.Tagline, Description: body.Description,
		Genres: body.Genres, Year: body.Year, AgeRating: body.AgeRating,
		Director: body.Director, Cast: body.Cast,
		PosterURL: body.PosterURL, BannerURL: body.BannerURL, TrailerURL: body.TrailerURL,
	})
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, result)
}

func (s *Server) handleSetMedia(w http.ResponseWriter, r *http.Request) {
	var body struct {
		PosterURL  string `json:"poster_url"`
		BannerURL  string `json:"banner_url"`
		TrailerURL string `json:"trailer_url"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeJSON(w, http.StatusBadRequest, errBody("invalid request body"))
		return
	}
	if err := s.setMedia.Handle(r.Context(), command.SetShowMediaCommand{
		ShowID: chi.URLParam(r, "showID"), PosterURL: body.PosterURL,
		BannerURL: body.BannerURL, TrailerURL: body.TrailerURL,
	}); err != nil {
		writeError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handlePublishShow(w http.ResponseWriter, r *http.Request) {
	var body struct{ Featured bool `json:"featured"` }
	_ = json.NewDecoder(r.Body).Decode(&body)

	showID := chi.URLParam(r, "showID")
	if err := s.publishShow.Handle(r.Context(), command.PublishShowCommand{
		ShowID: showID, Featured: body.Featured,
	}); err != nil {
		writeError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)

	// Fire notification asynchronously so the admin response isn't delayed.
	// Fetch show details for a rich event payload, then pg_notify → listener
	// → hub.Broadcast() → all connected SSE clients receive it.
	if s.notify != nil {
		go func() {
			ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
			defer cancel()
			detail, err := s.getShow.Handle(ctx, query.GetShowQuery{ShowID: showID})
			if err != nil {
				return
			}
			s.notify(ctx, sse.ContentEvent{
				Type:      "new_show",
				ShowID:    showID,
				Title:     detail.Title,
				Tagline:   detail.Tagline,
				PosterURL: detail.PosterURL,
			})
		}()
	}
}

func (s *Server) handleFeatureShow(w http.ResponseWriter, r *http.Request) {
	s.toggleFeature(w, r, true)
}

func (s *Server) handleUnfeatureShow(w http.ResponseWriter, r *http.Request) {
	s.toggleFeature(w, r, false)
}

func (s *Server) toggleFeature(w http.ResponseWriter, r *http.Request, feature bool) {
	sh, err := s.getShow.Handle(r.Context(), query.GetShowQuery{ShowID: chi.URLParam(r, "showID")})
	if err != nil {
		writeError(w, err)
		return
	}
	if err := s.publishShow.Handle(r.Context(), command.PublishShowCommand{
		ShowID: sh.ID, Featured: feature,
	}); err != nil {
		writeError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleAddEpisode(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Title         string `json:"title"`
		Description   string `json:"description"`
		SeasonNumber  int    `json:"season_number"`
		EpisodeNumber int    `json:"episode_number"`
		DurationMins  int    `json:"duration_mins"`
		VideoKey      string `json:"video_key"`
		ThumbnailURL  string `json:"thumbnail_url"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeJSON(w, http.StatusBadRequest, errBody("invalid request body"))
		return
	}
	result, err := s.addEpisode.Handle(r.Context(), command.AddEpisodeCommand{
		ShowID: chi.URLParam(r, "showID"), Title: body.Title, Description: body.Description,
		SeasonNumber: body.SeasonNumber, EpisodeNumber: body.EpisodeNumber, DurationMins: body.DurationMins,
		VideoKey: body.VideoKey, ThumbnailURL: body.ThumbnailURL,
	})
	if err != nil {
		writeError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, result)
}

func (s *Server) handleMarkEpisodeReady(w http.ResponseWriter, r *http.Request) {
	if err := s.markEpisodeReady.Handle(r.Context(), command.MarkEpisodeReadyCommand{
		EpisodeID: chi.URLParam(r, "episodeID"),
	}); err != nil {
		writeError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleUpdateShow(w http.ResponseWriter, r *http.Request) {
	var body struct {
		ShowType    string   `json:"show_type"`
		Title       string   `json:"title"`
		Tagline     string   `json:"tagline"`
		Description string   `json:"description"`
		Genres      []string `json:"genres"`
		Year        int      `json:"year"`
		AgeRating   string   `json:"age_rating"`
		Director    string   `json:"director"`
		Cast        []string `json:"cast"`
		PosterURL   string   `json:"poster_url"`
		BannerURL   string   `json:"banner_url"`
		TrailerURL  string   `json:"trailer_url"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeJSON(w, http.StatusBadRequest, errBody("invalid request body"))
		return
	}
	if err := s.updateShow.Handle(r.Context(), command.UpdateShowCommand{
		ShowID: chi.URLParam(r, "showID"), ShowType: body.ShowType,
		Title: body.Title, Tagline: body.Tagline, Description: body.Description,
		Genres: body.Genres, Year: body.Year, AgeRating: body.AgeRating,
		Director: body.Director, Cast: body.Cast,
		PosterURL: body.PosterURL, BannerURL: body.BannerURL, TrailerURL: body.TrailerURL,
	}); err != nil {
		writeError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleUpdateEpisode(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Title        string `json:"title"`
		Description  string `json:"description"`
		DurationMins int    `json:"duration_mins"`
		VideoKey     string `json:"video_key"`
		ThumbnailURL string `json:"thumbnail_url"`
		IntroStart   int    `json:"intro_start"`
		IntroEnd     int    `json:"intro_end"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeJSON(w, http.StatusBadRequest, errBody("invalid request body"))
		return
	}
	if err := s.updateEpisode.Handle(r.Context(), command.UpdateEpisodeCommand{
		EpisodeID: chi.URLParam(r, "episodeID"),
		Title: body.Title, Description: body.Description, DurationMins: body.DurationMins,
		VideoKey: body.VideoKey, ThumbnailURL: body.ThumbnailURL,
		IntroStart: body.IntroStart, IntroEnd: body.IntroEnd,
	}); err != nil {
		writeError(w, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// ── Watchlist handlers ────────────────────────────────────────────────────────

func (s *Server) handleWatchlistAdd(w http.ResponseWriter, r *http.Request) {
	userID := r.Header.Get("X-User-ID")
	if err := s.watchlist.Add(r.Context(), userID, chi.URLParam(r, "showID")); err != nil {
		writeJSON(w, http.StatusInternalServerError, errBody("internal server error"))
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleWatchlistRemove(w http.ResponseWriter, r *http.Request) {
	userID := r.Header.Get("X-User-ID")
	if err := s.watchlist.Remove(r.Context(), userID, chi.URLParam(r, "showID")); err != nil {
		writeJSON(w, http.StatusInternalServerError, errBody("internal server error"))
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleWatchlistList(w http.ResponseWriter, r *http.Request) {
	userID := r.Header.Get("X-User-ID")
	items, err := s.watchlist.ListForUser(r.Context(), userID, 100)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, errBody("internal server error"))
		return
	}
	type item struct {
		ShowID    string `json:"show_id"`
		Title     string `json:"title"`
		PosterURL string `json:"poster_url"`
		Genres    string `json:"genres"`
		Year      int    `json:"year"`
		AgeRating string `json:"age_rating"`
	}
	out := make([]item, 0, len(items))
	for _, it := range items {
		out = append(out, item{
			ShowID: it.ShowID, Title: it.Title, PosterURL: it.PosterURL,
			Genres: it.Genres, Year: it.Year, AgeRating: it.AgeRating,
		})
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": out})
}

func (s *Server) handleWatchlistCheck(w http.ResponseWriter, r *http.Request) {
	userID := r.Header.Get("X-User-ID")
	in, err := s.watchlist.IsInList(r.Context(), userID, chi.URLParam(r, "showID"))
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, errBody("internal server error"))
		return
	}
	writeJSON(w, http.StatusOK, map[string]bool{"in_list": in})
}

// ── Similar shows handler ─────────────────────────────────────────────────────

func (s *Server) handleSimilarShows(w http.ResponseWriter, r *http.Request) {
	showID := chi.URLParam(r, "showID")
	limit := intParam(r, "limit", 8)

	detail, err := s.getShow.Handle(r.Context(), query.GetShowQuery{ShowID: showID})
	if err != nil {
		writeError(w, err)
		return
	}

	summaries, err := s.findSimilar.Handle(r.Context(), query.FindSimilarQuery{
		ExcludeID: showID,
		Genres:    detail.Genres,
		Limit:     limit,
	})
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, errBody("internal server error"))
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"shows": summaries})
}

// ── Trending handler ──────────────────────────────────────────────────────────

func (s *Server) handleTrendingShows(w http.ResponseWriter, r *http.Request) {
	days := intParam(r, "days", 7)
	limit := intParam(r, "limit", 12)
	if limit > 40 {
		limit = 40
	}
	trending, err := s.analytics.GetTrending(r.Context(), days, limit)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, errBody("internal server error"))
		return
	}
	type item struct {
		ShowID    string `json:"ShowID"`
		Title     string `json:"Title"`
		PosterURL string `json:"PosterURL"`
		BannerURL string `json:"BannerURL"`
		Tagline   string `json:"Tagline"`
		ViewCount int    `json:"ViewCount"`
	}
	out := make([]item, 0, len(trending))
	for _, t := range trending {
		out = append(out, item{t.ShowID, t.Title, t.PosterURL, t.BannerURL, t.Tagline, t.ViewCount})
	}
	writeJSON(w, http.StatusOK, map[string]any{"shows": out})
}

// ── Admin analytics handler ───────────────────────────────────────────────────

func (s *Server) handleAnalytics(w http.ResponseWriter, r *http.Request) {
	stats, err := s.analytics.GetStats(r.Context())
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, errBody("internal server error"))
		return
	}
	type topShow struct {
		ShowID           string  `json:"show_id"`
		Title            string  `json:"title"`
		PosterURL        string  `json:"poster_url"`
		ViewCount        int     `json:"view_count"`
		AvgCompletionPct float64 `json:"avg_completion_pct"`
	}
	tops := make([]topShow, 0, len(stats.TopShows))
	for _, t := range stats.TopShows {
		tops = append(tops, topShow{
			ShowID: t.ShowID, Title: t.Title, PosterURL: t.PosterURL,
			ViewCount: t.ViewCount, AvgCompletionPct: t.AvgCompletionPct,
		})
	}
	writeJSON(w, http.StatusOK, map[string]any{
		"published_shows": stats.PublishedShows,
		"ready_episodes":  stats.ReadyEpisodes,
		"unique_viewers":  stats.UniqueViewers,
		"total_views":     stats.TotalViews,
		"top_shows":       tops,
	})
}

// ── Rating handlers ───────────────────────────────────────────────────────────

func (s *Server) handleRateShow(w http.ResponseWriter, r *http.Request) {
	userID := r.Header.Get("X-User-ID")
	showID := chi.URLParam(r, "showID")
	var body struct {
		Stars       int    `json:"stars"`
		Review      string `json:"review"`
		DisplayName string `json:"display_name"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeJSON(w, http.StatusBadRequest, errBody("invalid request body"))
		return
	}
	if body.Stars < 1 || body.Stars > 5 {
		writeJSON(w, http.StatusUnprocessableEntity, errBody("stars must be 1–5"))
		return
	}
	if err := s.ratings.UpsertRating(r.Context(), showID, userID, body.DisplayName, body.Stars, body.Review); err != nil {
		writeJSON(w, http.StatusInternalServerError, errBody("internal server error"))
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleListReviews(w http.ResponseWriter, r *http.Request) {
	showID := chi.URLParam(r, "showID")
	limit := intParam(r, "limit", 20)
	if limit > 50 {
		limit = 50
	}
	rows, err := s.ratings.ListReviews(r.Context(), showID, limit)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, errBody("internal server error"))
		return
	}
	type reviewItem struct {
		DisplayName string `json:"display_name"`
		Stars       int    `json:"stars"`
		Review      string `json:"review"`
		UpdatedAt   string `json:"updated_at"`
	}
	items := make([]reviewItem, 0, len(rows))
	for _, row := range rows {
		items = append(items, reviewItem{
			DisplayName: row.DisplayName,
			Stars:       row.Stars,
			Review:      row.Review,
			UpdatedAt:   row.UpdatedAt.Format(time.RFC3339),
		})
	}
	writeJSON(w, http.StatusOK, map[string]any{"reviews": items})
}

func (s *Server) handleGetRating(w http.ResponseWriter, r *http.Request) {
	showID := chi.URLParam(r, "showID")
	avg, count, err := s.ratings.GetSummary(r.Context(), showID)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, errBody("internal server error"))
		return
	}
	resp := map[string]any{
		"avg_stars":    avg,
		"rating_count": count,
		"user_stars":   0,
		"user_review":  "",
	}
	// If JWT present, attach user's own rating
	if userID := r.Header.Get("X-User-ID"); userID == "" {
		// Try to extract from Authorization without requiring it
		if s.jwt != nil {
			auth := r.Header.Get("Authorization")
			if len(auth) > 7 && auth[:7] == "Bearer " {
				if uid, _, verr := s.jwt.Verify(auth[7:]); verr == nil {
					stars, review, found, _ := s.ratings.GetUserRating(r.Context(), showID, uid)
					if found {
						resp["user_stars"] = stars
						resp["user_review"] = review
					}
				}
			}
		}
	} else {
		stars, review, found, _ := s.ratings.GetUserRating(r.Context(), showID, userID)
		if found {
			resp["user_stars"] = stars
			resp["user_review"] = review
		}
	}
	writeJSON(w, http.StatusOK, resp)
}

// ── User list (collections) handlers ─────────────────────────────────────────

func (s *Server) handleListUserLists(w http.ResponseWriter, r *http.Request) {
	userID := r.Header.Get("X-User-ID")
	lists, err := s.userLists.ListByUser(r.Context(), userID)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, errBody("internal server error"))
		return
	}
	type listItem struct {
		ID        string `json:"id"`
		Name      string `json:"name"`
		CreatedAt string `json:"created_at"`
	}
	out := make([]listItem, 0, len(lists))
	for _, l := range lists {
		out = append(out, listItem{ID: l.ID, Name: l.Name, CreatedAt: l.CreatedAt.Format(time.RFC3339)})
	}
	writeJSON(w, http.StatusOK, map[string]any{"lists": out})
}

func (s *Server) handleCreateList(w http.ResponseWriter, r *http.Request) {
	userID := r.Header.Get("X-User-ID")
	var body struct {
		Name string `json:"name"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.Name == "" {
		writeJSON(w, http.StatusBadRequest, errBody("name is required"))
		return
	}
	id := newID()
	if err := s.userLists.Create(r.Context(), id, userID, body.Name); err != nil {
		writeJSON(w, http.StatusInternalServerError, errBody("internal server error"))
		return
	}
	writeJSON(w, http.StatusCreated, map[string]string{"id": id})
}

func (s *Server) handleDeleteList(w http.ResponseWriter, r *http.Request) {
	userID := r.Header.Get("X-User-ID")
	if err := s.userLists.Delete(r.Context(), chi.URLParam(r, "listID"), userID); err != nil {
		writeJSON(w, http.StatusNotFound, errBody("list not found"))
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleGetListItems(w http.ResponseWriter, r *http.Request) {
	userID := r.Header.Get("X-User-ID")
	items, err := s.userLists.GetItems(r.Context(), chi.URLParam(r, "listID"), userID)
	if err != nil {
		writeJSON(w, http.StatusNotFound, errBody(err.Error()))
		return
	}
	type itemRow struct {
		ShowID    string `json:"show_id"`
		Title     string `json:"title"`
		PosterURL string `json:"poster_url"`
		AddedAt   string `json:"added_at"`
	}
	out := make([]itemRow, 0, len(items))
	for _, it := range items {
		out = append(out, itemRow{
			ShowID:    it.ShowID,
			Title:     it.Title,
			PosterURL: it.PosterURL,
			AddedAt:   it.AddedAt.Format(time.RFC3339),
		})
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": out})
}

func (s *Server) handleAddListItem(w http.ResponseWriter, r *http.Request) {
	userID := r.Header.Get("X-User-ID")
	err := s.userLists.AddItem(r.Context(), chi.URLParam(r, "listID"), userID, chi.URLParam(r, "showID"))
	if err != nil {
		if err.Error() == "list not found" {
			writeJSON(w, http.StatusNotFound, errBody("list not found"))
			return
		}
		if err.Error() == "forbidden" {
			writeJSON(w, http.StatusForbidden, errBody("forbidden"))
			return
		}
		writeJSON(w, http.StatusInternalServerError, errBody("internal server error"))
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleRemoveListItem(w http.ResponseWriter, r *http.Request) {
	userID := r.Header.Get("X-User-ID")
	_ = s.userLists.RemoveItem(r.Context(), chi.URLParam(r, "listID"), userID, chi.URLParam(r, "showID"))
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleShowInLists(w http.ResponseWriter, r *http.Request) {
	userID := r.Header.Get("X-User-ID")
	listIDs, err := s.userLists.GetListsContainingShow(r.Context(), userID, chi.URLParam(r, "showID"))
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, errBody("internal server error"))
		return
	}
	if listIDs == nil {
		listIDs = []string{}
	}
	writeJSON(w, http.StatusOK, map[string]any{"list_ids": listIDs})
}

// ── Caption handlers ──────────────────────────────────────────────────────────

func (s *Server) handleListCaptions(w http.ResponseWriter, r *http.Request) {
	caps, err := s.captions.FindByEpisodeID(r.Context(), chi.URLParam(r, "episodeID"))
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, errBody("internal server error"))
		return
	}
	type item struct {
		ID        string `json:"id"`
		EpisodeID string `json:"episode_id"`
		Language  string `json:"language"`
		Label     string `json:"label"`
		VttURL    string `json:"vtt_url"`
	}
	out := make([]item, 0, len(caps))
	for _, c := range caps {
		out = append(out, item{c.ID, c.EpisodeID, c.Language, c.Label, c.VttURL})
	}
	writeJSON(w, http.StatusOK, map[string]any{"captions": out})
}

func (s *Server) handleCreateCaption(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Language string `json:"language"`
		Label    string `json:"label"`
		VttURL   string `json:"vtt_url"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.VttURL == "" {
		writeJSON(w, http.StatusBadRequest, errBody("vtt_url is required"))
		return
	}
	if body.Language == "" {
		body.Language = "en"
	}
	if body.Label == "" {
		body.Label = "English"
	}
	id := newID()
	if err := s.captions.Save(r.Context(), postgres.Caption{
		ID:        id,
		EpisodeID: chi.URLParam(r, "episodeID"),
		Language:  body.Language,
		Label:     body.Label,
		VttURL:    body.VttURL,
	}); err != nil {
		writeJSON(w, http.StatusInternalServerError, errBody("internal server error"))
		return
	}
	writeJSON(w, http.StatusCreated, map[string]string{"id": id})
}

func (s *Server) handleDeleteCaption(w http.ResponseWriter, r *http.Request) {
	if err := s.captions.Delete(r.Context(), chi.URLParam(r, "captionID")); err != nil {
		writeJSON(w, http.StatusNotFound, errBody("caption not found"))
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// ── Profile handlers ──────────────────────────────────────────────────────────

func (s *Server) handleListProfiles(w http.ResponseWriter, r *http.Request) {
	userID := r.Header.Get("X-User-ID")
	profs, err := s.profiles.ListByUser(r.Context(), userID)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, errBody("internal server error"))
		return
	}
	type item struct {
		ID           string `json:"id"`
		Name         string `json:"name"`
		AvatarColor  string `json:"avatar_color"`
		MaxAgeRating string `json:"max_age_rating"`
		HasPIN       bool   `json:"has_pin"`
	}
	out := make([]item, 0, len(profs))
	for _, p := range profs {
		out = append(out, item{p.ID, p.Name, p.AvatarColor, p.MaxAgeRating, p.HasPIN})
	}
	writeJSON(w, http.StatusOK, map[string]any{"profiles": out})
}

func (s *Server) handleSetParentalControls(w http.ResponseWriter, r *http.Request) {
	userID := r.Header.Get("X-User-ID")
	profileID := chi.URLParam(r, "profileID")
	var body struct {
		PIN          string `json:"pin"`
		MaxAgeRating string `json:"max_age_rating"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeJSON(w, http.StatusBadRequest, errBody("invalid request body"))
		return
	}
	if err := s.profiles.SetParentalControls(r.Context(), profileID, userID, body.PIN, body.MaxAgeRating); err != nil {
		writeJSON(w, http.StatusInternalServerError, errBody("internal server error"))
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleVerifyPIN(w http.ResponseWriter, r *http.Request) {
	profileID := chi.URLParam(r, "profileID")
	var body struct {
		PIN string `json:"pin"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.PIN == "" {
		writeJSON(w, http.StatusBadRequest, errBody("pin is required"))
		return
	}
	ok, err := s.profiles.VerifyPIN(r.Context(), profileID, body.PIN)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, errBody("internal server error"))
		return
	}
	writeJSON(w, http.StatusOK, map[string]bool{"valid": ok})
}

func (s *Server) handleCreateProfile(w http.ResponseWriter, r *http.Request) {
	userID := r.Header.Get("X-User-ID")
	var body struct {
		Name        string `json:"name"`
		AvatarColor string `json:"avatar_color"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.Name == "" {
		writeJSON(w, http.StatusBadRequest, errBody("name is required"))
		return
	}
	count, _ := s.profiles.CountByUser(r.Context(), userID)
	if count >= 5 {
		writeJSON(w, http.StatusUnprocessableEntity, errBody("maximum 5 profiles per account"))
		return
	}
	if body.AvatarColor == "" {
		body.AvatarColor = "#d4af37"
	}
	id := newID()
	if err := s.profiles.Create(r.Context(), id, userID, body.Name, body.AvatarColor); err != nil {
		writeJSON(w, http.StatusInternalServerError, errBody("internal server error"))
		return
	}
	writeJSON(w, http.StatusCreated, map[string]string{"id": id})
}

func (s *Server) handleDeleteProfile(w http.ResponseWriter, r *http.Request) {
	userID := r.Header.Get("X-User-ID")
	if err := s.profiles.Delete(r.Context(), chi.URLParam(r, "profileID"), userID); err != nil {
		writeJSON(w, http.StatusNotFound, errBody("profile not found"))
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// ── Helpers ───────────────────────────────────────────────────────────────────

func corsMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE,OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type,Authorization,X-User-ID,X-Admin-Key")
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}

func writeJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(body)
}

func errBody(msg string) map[string]string { return map[string]string{"error": msg} }

func writeError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, show.ErrNotFound), errors.Is(err, show.ErrEpisodeNotFound):
		writeJSON(w, http.StatusNotFound, errBody(err.Error()))
	case errors.Is(err, show.ErrAlreadyPublished), errors.Is(err, show.ErrNoPoster), errors.Is(err, show.ErrInvalidTitle):
		writeJSON(w, http.StatusUnprocessableEntity, errBody(err.Error()))
	case sharederrs.IsNotFound(err):
		writeJSON(w, http.StatusNotFound, errBody(err.Error()))
	case sharederrs.IsConflict(err):
		writeJSON(w, http.StatusConflict, errBody(err.Error()))
	case sharederrs.IsValidation(err):
		writeJSON(w, http.StatusUnprocessableEntity, errBody(err.Error()))
	case sharederrs.IsUnauthorized(err):
		writeJSON(w, http.StatusUnauthorized, errBody(err.Error()))
	default:
		writeJSON(w, http.StatusInternalServerError, errBody("internal server error"))
	}
}

// ── Episode comment handlers ──────────────────────────────────────────────────

func (s *Server) handleListComments(w http.ResponseWriter, r *http.Request) {
	episodeID := chi.URLParam(r, "episodeID")
	limit := intParam(r, "limit", 50)
	offset := intParam(r, "offset", 0)
	comments, err := s.discussions.List(r.Context(), episodeID, limit, offset)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, errBody("internal server error"))
		return
	}
	type item struct {
		ID          string `json:"id"`
		UserID      string `json:"user_id"`
		DisplayName string `json:"display_name"`
		Body        string `json:"body"`
		Spoiler     bool   `json:"spoiler"`
		CreatedAt   string `json:"created_at"`
	}
	out := make([]item, 0, len(comments))
	for _, c := range comments {
		out = append(out, item{c.ID, c.UserID, c.DisplayName, c.Body, c.Spoiler, c.CreatedAt.Format(time.RFC3339)})
	}
	writeJSON(w, http.StatusOK, map[string]any{"comments": out})
}

func (s *Server) handlePostComment(w http.ResponseWriter, r *http.Request) {
	episodeID := chi.URLParam(r, "episodeID")
	userID := r.Header.Get("X-User-ID")
	var body struct {
		DisplayName string `json:"display_name"`
		Body        string `json:"body"`
		Spoiler     bool   `json:"spoiler"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.Body == "" {
		writeJSON(w, http.StatusBadRequest, errBody("body is required"))
		return
	}
	if body.DisplayName == "" {
		body.DisplayName = "Anonymous"
	}
	id := newID()
	if err := s.discussions.Add(r.Context(), id, episodeID, userID, body.DisplayName, body.Body, body.Spoiler); err != nil {
		writeJSON(w, http.StatusInternalServerError, errBody("internal server error"))
		return
	}
	writeJSON(w, http.StatusCreated, map[string]string{"id": id})
}

func (s *Server) handleDeleteUserComment(w http.ResponseWriter, r *http.Request) {
	userID := r.Header.Get("X-User-ID")
	if err := s.discussions.Delete(r.Context(), chi.URLParam(r, "id"), userID); err != nil {
		writeJSON(w, http.StatusNotFound, errBody("comment not found"))
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// ── Admin comment handlers ────────────────────────────────────────────────────

func (s *Server) handleAdminListComments(w http.ResponseWriter, r *http.Request) {
	q := r.URL.Query().Get("q")
	flaggedOnly := r.URL.Query().Get("flagged") == "true"
	limit := intParam(r, "limit", 25)
	offset := intParam(r, "offset", 0)
	comments, total, err := s.discussions.AdminListComments(r.Context(), q, flaggedOnly, limit, offset)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, errBody("internal server error"))
		return
	}
	type commentView struct {
		ID               string `json:"id"`
		EpisodeID        string `json:"episode_id"`
		ShowID           string `json:"show_id"`
		ShowTitle        string `json:"show_title"`
		EpisodeTitle     string `json:"episode_title"`
		UserID           string `json:"user_id"`
		Body             string `json:"body"`
		IsSpoiler        bool   `json:"is_spoiler"`
		Flagged          bool   `json:"flagged"`
		FlagReason       string `json:"flag_reason"`
		ModerationStatus string `json:"moderation_status"`
		CreatedAt        string `json:"created_at"`
	}
	out := make([]commentView, 0, len(comments))
	for _, c := range comments {
		out = append(out, commentView{
			ID:               c.ID,
			EpisodeID:        c.EpisodeID,
			ShowID:           c.ShowID,
			ShowTitle:        c.ShowTitle,
			EpisodeTitle:     c.EpisodeTitle,
			UserID:           c.UserID,
			Body:             c.Body,
			IsSpoiler:        c.IsSpoiler,
			Flagged:          c.Flagged,
			FlagReason:       c.FlagReason,
			ModerationStatus: c.ModerationStatus,
			CreatedAt:        c.CreatedAt.Format(time.RFC3339),
		})
	}
	writeJSON(w, http.StatusOK, map[string]any{"comments": out, "total": total})
}

func (s *Server) handleAdminDeleteComment(w http.ResponseWriter, r *http.Request) {
	if err := s.discussions.AdminDeleteComment(r.Context(), chi.URLParam(r, "id")); err != nil {
		writeJSON(w, http.StatusInternalServerError, errBody("internal server error"))
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleAdminModerateComment(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Status string `json:"status"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || (body.Status != "approved" && body.Status != "removed" && body.Status != "ok") {
		writeJSON(w, http.StatusBadRequest, errBody("status must be ok, approved, or removed"))
		return
	}
	if err := s.discussions.AdminModerateComment(r.Context(), chi.URLParam(r, "id"), body.Status); err != nil {
		writeJSON(w, http.StatusInternalServerError, errBody("internal server error"))
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleFlagComment(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Reason string `json:"reason"`
	}
	json.NewDecoder(r.Body).Decode(&body) //nolint:errcheck
	if err := s.discussions.FlagComment(r.Context(), chi.URLParam(r, "id"), body.Reason); err != nil {
		writeJSON(w, http.StatusInternalServerError, errBody("internal server error"))
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// ── Admin broadcast handler ───────────────────────────────────────────────────

func (s *Server) handleAdminBroadcast(w http.ResponseWriter, r *http.Request) {
	var body struct {
		Title   string `json:"title"`
		Message string `json:"message"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil {
		writeJSON(w, http.StatusBadRequest, errBody("invalid request body"))
		return
	}
	if body.Title == "" || body.Message == "" {
		writeJSON(w, http.StatusUnprocessableEntity, errBody("title and message are required"))
		return
	}
	s.hub.Broadcast(sse.ContentEvent{
		Type:    "content_notification",
		Title:   body.Title,
		Tagline: body.Message,
	})
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleAdminScheduleShow(w http.ResponseWriter, r *http.Request) {
	showID := chi.URLParam(r, "showID")
	var body struct {
		PublishAt string `json:"publish_at"`
	}
	if err := json.NewDecoder(r.Body).Decode(&body); err != nil || body.PublishAt == "" {
		writeJSON(w, http.StatusBadRequest, errBody("publish_at is required"))
		return
	}
	t, err := time.Parse(time.RFC3339, body.PublishAt)
	if err != nil {
		t, err = time.ParseInLocation("2006-01-02T15:04", body.PublishAt, time.Local)
		if err != nil {
			writeJSON(w, http.StatusBadRequest, errBody("invalid publish_at format"))
			return
		}
	}
	if err := s.showRepo.SetPublishAt(r.Context(), showID, t); err != nil {
		writeJSON(w, http.StatusInternalServerError, errBody("internal server error"))
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Server) handleAdminScheduledShows(w http.ResponseWriter, r *http.Request) {
	shows, err := s.showRepo.AdminListScheduled(r.Context())
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, errBody("internal server error"))
		return
	}
	type showView struct {
		ID        string  `json:"id"`
		Title     string  `json:"title"`
		Status    string  `json:"status"`
		PublishAt *string `json:"publish_at"`
	}
	out := make([]showView, 0, len(shows))
	for _, s := range shows {
		var pa *string
		if s.PublishAt != nil {
			v := s.PublishAt.UTC().Format(time.RFC3339)
			pa = &v
		}
		out = append(out, showView{ID: s.ID, Title: s.Title, Status: s.Status, PublishAt: pa})
	}
	writeJSON(w, http.StatusOK, map[string]any{"shows": out})
}

func newID() string { return uuid.New().String() }

func intParam(r *http.Request, key string, def int) int {
	s := r.URL.Query().Get(key)
	if s == "" {
		return def
	}
	n, err := strconv.Atoi(s)
	if err != nil || n < 0 {
		return def
	}
	return n
}
