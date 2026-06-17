package main

import (
	"bytes"
	"context"
	"encoding/json"
	"log"
	"net/http"
	"os/signal"
	"syscall"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/lukemakhanu/juno_stream/services/content/application/command"
	"github.com/lukemakhanu/juno_stream/services/content/application/query"
	"github.com/lukemakhanu/juno_stream/services/content/config"
	contentemail "github.com/lukemakhanu/juno_stream/services/content/infrastructure/email"
	contenthttp "github.com/lukemakhanu/juno_stream/services/content/infrastructure/http"
	"github.com/lukemakhanu/juno_stream/services/content/infrastructure/postgres"
	"github.com/lukemakhanu/juno_stream/services/content/infrastructure/sse"
	"github.com/lukemakhanu/juno_stream/services/identity/infrastructure/token"
)

func main() {
	cfg, err := config.Load()
	if err != nil {
		log.Fatalf("config: %v", err)
	}

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	pool, err := pgxpool.New(ctx, cfg.DBUrl)
	if err != nil {
		log.Fatalf("db connect: %v", err)
	}
	defer pool.Close()

	if err := pool.Ping(ctx); err != nil {
		log.Fatalf("db ping: %v", err)
	}

	// ── Repositories ──────────────────────────────────────────────────────────
	showRepo          := postgres.NewShowRepository(pool)
	episodeRepo       := postgres.NewEpisodeRepository(pool)
	watchProgressRepo := postgres.NewWatchProgressRepository(pool)
	watchlistRepo     := postgres.NewWatchlistRepository(pool)
	userListsRepo     := postgres.NewUserListRepository(pool)
	analyticsRepo     := postgres.NewAnalyticsRepository(pool)
	ratingRepo        := postgres.NewRatingRepository(pool)
	captionRepo       := postgres.NewCaptionRepository(pool)
	profileRepo       := postgres.NewProfileRepository(pool)
	discussionRepo    := postgres.NewDiscussionRepository(pool)

	// ── Command handlers ──────────────────────────────────────────────────────
	createShowH    := command.NewCreateShowHandler(showRepo)
	publishShowH   := command.NewPublishShowHandler(showRepo)
	setMediaH      := command.NewSetShowMediaHandler(showRepo)
	updateShowH    := command.NewUpdateShowHandler(showRepo)
	addEpisodeH    := command.NewAddEpisodeHandler(showRepo, episodeRepo)
	markReadyH     := command.NewMarkEpisodeReadyHandler(episodeRepo)
	updateEpisodeH := command.NewUpdateEpisodeHandler(episodeRepo)

	// ── Query handlers ────────────────────────────────────────────────────────
	getShowH      := query.NewGetShowHandler(showRepo, episodeRepo)
	getEpisodeH   := query.NewGetEpisodeHandler(showRepo, episodeRepo)
	listShowsH    := query.NewListShowsHandler(showRepo, episodeRepo)
	listFeaturedH := query.NewListFeaturedHandler(showRepo, episodeRepo)
	searchShowsH  := query.NewSearchShowsHandler(showRepo, episodeRepo)
	listAllH      := query.NewListAllShowsHandler(showRepo, episodeRepo)
	findSimilarH  := query.NewFindSimilarHandler(showRepo, episodeRepo)

	// ── JWT verifier (optional) ───────────────────────────────────────────────
	var jwtSvc contenthttp.TokenVerifier
	if cfg.JWTSecret != "" {
		jwtSvc = token.NewJWTService(cfg.JWTSecret, 15*time.Minute)
	}

	// ── SSE notification hub + PostgreSQL LISTEN/NOTIFY ───────────────────────
	//
	// The hub holds all active browser SSE connections. The PostgreSQL listener
	// receives pg_notify('content_events', ...) events — even those fired by
	// other backend instances sharing the same DB — and broadcasts them to the
	// local hub. This gives horizontal scalability without an external broker.
	hub := sse.NewHub()
	go postgres.RunListener(ctx, cfg.DBUrl, hub)

	// Email notifier — sends to CONTENT_NOTIFY_EMAILS on new_show events.
	emailNotifier := contentemail.New(contentemail.Config{
		Host:     cfg.SMTPHost,
		Port:     cfg.SMTPPort,
		User:     cfg.SMTPUser,
		Password: cfg.SMTPPassword,
		From:     cfg.SMTPFrom,
	}, cfg.NotifyEmails)

	// Subscribe to hub events and forward new_show events to email + identity notify.
	emailCh, emailUnsub := hub.Subscribe()
	go func() {
		defer emailUnsub()
		for {
			select {
			case event := <-emailCh:
				if event.Type == "new_show" {
					showURL := "http://localhost:5174/shows/" + event.ShowID
					go emailNotifier.SendNewShow(event.Title, event.Tagline, event.PosterURL, showURL)
					go notifyIdentityNewShow(cfg.IdentityAddr, cfg.AdminKey, event.Title, event.PosterURL)
				}
			case <-ctx.Done():
				return
			}
		}
	}()

	// notifyFn is called after a show is published. It uses pg_notify so that
	// every running instance (via its own listener) broadcasts to its clients.
	notifyFn := func(nctx context.Context, event sse.ContentEvent) {
		payload, err := json.Marshal(event)
		if err != nil {
			return
		}
		if _, err := pool.Exec(nctx, "SELECT pg_notify('content_events', $1)", string(payload)); err != nil {
			log.Printf("pg_notify: %v", err)
		}
	}

	// ── HTTP server ───────────────────────────────────────────────────────────
	srv := contenthttp.NewServer(
		cfg.AdminKey, jwtSvc,
		watchProgressRepo, watchlistRepo, userListsRepo, analyticsRepo, ratingRepo,
		captionRepo, profileRepo, discussionRepo, showRepo,
		hub, notifyFn,
		createShowH, publishShowH, setMediaH, addEpisodeH, markReadyH, updateShowH, updateEpisodeH,
		getShowH, getEpisodeH, listShowsH, listFeaturedH, searchShowsH, listAllH,
		findSimilarH,
	)

	httpSrv := &http.Server{
		Addr:         ":" + cfg.HTTPPort,
		Handler:      srv.Handler(),
		ReadTimeout:  cfg.HTTPReadTimeout,
		WriteTimeout: cfg.HTTPWriteTimeout,
	}

	go func() {
		log.Printf("content service listening on :%s", cfg.HTTPPort)
		if err := httpSrv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("listen: %v", err)
		}
	}()

	// Auto-publish shows when their scheduled publish_at time arrives.
	go func() {
		ticker := time.NewTicker(1 * time.Minute)
		defer ticker.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-ticker.C:
				ids, err := showRepo.PublishDueShows(ctx)
				if err != nil {
					log.Printf("scheduler: %v", err)
					continue
				}
				for _, id := range ids {
					log.Printf("scheduler: auto-published show %s", id)
				}
			}
		}
	}()

	<-ctx.Done()
	log.Println("content service: shutting down…")

	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := httpSrv.Shutdown(shutdownCtx); err != nil {
		log.Printf("shutdown: %v", err)
	}
}

func notifyIdentityNewShow(identityAddr, adminKey, title, posterURL string) {
	buf, _ := json.Marshal(map[string]string{"title": title, "poster_url": posterURL})
	req, err := http.NewRequest(http.MethodPost, identityAddr+"/auth/admin/notify/new-show", bytes.NewReader(buf))
	if err != nil {
		return
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-Admin-Key", adminKey)
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		log.Printf("identity notify: %v", err)
		return
	}
	resp.Body.Close()
}
