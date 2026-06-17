package main

import (
	"context"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"github.com/lukemakhanu/juno_stream/services/subscription/application/command"
	"github.com/lukemakhanu/juno_stream/services/subscription/application/query"
	"github.com/lukemakhanu/juno_stream/services/subscription/config"
	httphandler "github.com/lukemakhanu/juno_stream/services/subscription/infrastructure/http"
	mpesainfra "github.com/lukemakhanu/juno_stream/services/subscription/infrastructure/mpesa"
	"github.com/lukemakhanu/juno_stream/services/subscription/infrastructure/postgres"
	stripeclient "github.com/lukemakhanu/juno_stream/services/subscription/infrastructure/stripe"
	"github.com/lukemakhanu/juno_stream/services/identity/infrastructure/token"
)

func main() {
	cfg, err := config.Load()
	if err != nil {
		log.Fatalf("config: %v", err)
	}

	pool, err := pgxpool.New(context.Background(), cfg.DatabaseURL)
	if err != nil {
		log.Fatalf("db connect: %v", err)
	}
	defer pool.Close()
	if err := pool.Ping(context.Background()); err != nil {
		log.Fatalf("db ping: %v", err)
	}

	accountRepo   := postgres.NewAccountRepository(pool)
	subRepo       := postgres.NewSubscriptionRepository(pool)
	planRepo      := postgres.NewPlanRepository(pool)
	mpesaRepo     := postgres.NewMpesaRepository(pool)
	paymentRepo   := postgres.NewPaymentRepository(pool)
	analyticsRepo := postgres.NewAnalyticsRepository(pool)
	settingsRepo  := postgres.NewSettingsRepository(pool)
	promoRepo     := postgres.NewPromoRepository(pool)

	mpesaClient  := mpesainfra.NewClient(cfg.MpesaConsumerKey, cfg.MpesaConsumerSecret, cfg.MpesaBusinessShortCode, cfg.MpesaPasskey, cfg.MpesaCallbackURL, mpesainfra.Env(cfg.MpesaEnv))
	mpesaAdapter := mpesainfra.NewAdapter(mpesaClient)

	var stripeClient *stripeclient.Client
	if cfg.StripeSecretKey != "" {
		stripeClient = stripeclient.NewClient(cfg.StripeSecretKey)
	}

	createAccountCmd := command.NewCreateAccountHandler(accountRepo)
	addMemberCmd     := command.NewAddFamilyMemberHandler(accountRepo)
	removeMemberCmd  := command.NewRemoveFamilyMemberHandler(accountRepo)
	cancelSubCmd     := command.NewCancelSubscriptionHandler(subRepo, stripeClient)
	activateSubCmd   := command.NewActivateSubscriptionHandler(accountRepo, subRepo, planRepo)
	initiateMpesaCmd := command.NewInitiateMpesaPaymentHandler(accountRepo, planRepo, mpesaRepo, mpesaAdapter)
	mpesaCallbackCmd := command.NewHandleMpesaCallbackHandler(mpesaRepo, subRepo, planRepo)

	getAccountQuery := query.NewGetAccountHandler(accountRepo, subRepo)
	listPlansQuery  := query.NewListPlansHandler(planRepo)

	var checkout command.CheckoutPort
	if stripeClient != nil {
		checkout = command.NewInitiateCheckoutHandler(accountRepo, planRepo, stripeClient)
	} else {
		log.Println("STRIPE_SECRET_KEY not set — using dev checkout (activates subscription immediately)")
		checkout = command.NewDevCheckoutHandler(accountRepo, planRepo, subRepo)
	}

	// JWT verifier — reads same secret as identity service
	jwtSecret := os.Getenv("IDENTITY_JWT_SECRET")
	var jwtSvc *token.JWTService
	if jwtSecret != "" {
		jwtSvc = token.NewJWTService(jwtSecret, 15*time.Minute)
	}

	mpesaHTTP := httphandler.NewMpesaHandler(initiateMpesaCmd, mpesaCallbackCmd)

	adminKey := os.Getenv("ADMIN_KEY")
	if adminKey == "" {
		adminKey = "juno-admin-dev"
	}

	apiSrv := httphandler.NewServer(
		cfg.HTTPPort,
		createAccountCmd, addMemberCmd, removeMemberCmd,
		checkout, cancelSubCmd,
		getAccountQuery, listPlansQuery,
		paymentRepo, analyticsRepo, settingsRepo, planRepo, promoRepo, adminKey,
		jwtSvc,
	)

	r := chi.NewRouter()
	r.Mount("/", apiSrv.Handler())
	r.Post("/v1/accounts/{accountID}/mpesa", mpesaHTTP.HandleInitiate)
	r.Post("/webhooks/mpesa", mpesaHTTP.HandleCallback)
	if cfg.StripeSecretKey != "" && cfg.StripeWebhookSecret != "" {
		stripeWebhook := httphandler.NewStripeWebhookHandler(cfg.StripeWebhookSecret, activateSubCmd, subRepo, cfg.DefaultPlanID)
		r.Post("/webhooks/stripe", stripeWebhook.ServeHTTP)
	}

	srv := &http.Server{
		Addr:         ":" + cfg.HTTPPort,
		Handler:      r,
		ReadTimeout:  15 * time.Second,
		WriteTimeout: 15 * time.Second,
		IdleTimeout:  60 * time.Second,
	}

	go func() {
		log.Printf("subscription HTTP server on :%s", cfg.HTTPPort)
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("serve: %v", err)
		}
	}()

	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit

	log.Println("shutting down subscription service...")
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	srv.Shutdown(ctx) //nolint:errcheck
}
