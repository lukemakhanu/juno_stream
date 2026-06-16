package main

import (
	"context"
	"fmt"
	"log"
	"net"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
	"google.golang.org/grpc"
	"google.golang.org/grpc/reflection"

	"github.com/lukemakhanu/juno_stream/services/identity/application/command"
	"github.com/lukemakhanu/juno_stream/services/identity/application/query"
	"github.com/lukemakhanu/juno_stream/services/identity/config"
	grpchandler "github.com/lukemakhanu/juno_stream/services/identity/infrastructure/grpc"
	identityhttp "github.com/lukemakhanu/juno_stream/services/identity/infrastructure/http"
	"github.com/lukemakhanu/juno_stream/services/identity/infrastructure/email"
	"github.com/lukemakhanu/juno_stream/services/identity/infrastructure/postgres"
	"github.com/lukemakhanu/juno_stream/services/identity/infrastructure/token"

	// TODO: Uncomment after running `make proto`
	// identityv1 "github.com/lukemakhanu/juno_stream/proto/gen/identity/v1"
)

// pgSubscriptionChecker queries the subscription DB to check active subscriptions.
type pgSubscriptionChecker struct{ pool *pgxpool.Pool }

func (c *pgSubscriptionChecker) IsSubscribed(ctx context.Context, userID string) (bool, error) {
	var exists bool
	err := c.pool.QueryRow(ctx, `
		SELECT EXISTS(
			SELECT 1 FROM subscriptions s
			JOIN accounts a ON a.id = s.account_id
			WHERE a.owner_user_id = $1
			  AND s.status = 'active'
			  AND s.current_period_end > NOW()
		)
	`, userID).Scan(&exists)
	return exists, err
}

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

	userRepo := postgres.NewUserRepository(pool)
	sessionRepo := postgres.NewSessionRepository(pool)
	resetRepo := postgres.NewPasswordResetRepository(pool)
	jwtSvc := token.NewJWTService(cfg.JWTSecret, cfg.JWTAccessTTL)

	// Subscription checker — queries subscription DB to embed subscribed claim in JWT.
	// Falls back to NoOp (everyone subscribed) when SUBSCRIPTION_DB_URL is not set.
	var subChecker command.SubscriptionChecker = command.NoOpSubscriptionChecker{}
	if cfg.SubscriptionDBUrl != "" {
		subPool, err := pgxpool.New(context.Background(), cfg.SubscriptionDBUrl)
		if err == nil && subPool.Ping(context.Background()) == nil {
			subChecker = &pgSubscriptionChecker{pool: subPool}
			defer subPool.Close()
		} else {
			log.Println("identity: could not connect to subscription DB — using NoOp checker")
		}
	}

	registerHandler := command.NewRegisterUserHandler(userRepo)
	loginHandler := command.NewLoginUserHandler(userRepo, sessionRepo, jwtSvc, subChecker)
	refreshHandler := command.NewRefreshTokenHandler(sessionRepo, jwtSvc, subChecker)
	logoutHandler := command.NewLogoutUserHandler(sessionRepo)
	getProfileHandler := query.NewGetUserProfileHandler(userRepo)
	lookupUserHandler := query.NewLookupUserHandler(userRepo)
	mailer := email.New(email.Config{
		Host:     cfg.SMTPHost,
		Port:     cfg.SMTPPort,
		User:     cfg.SMTPUser,
		Password: cfg.SMTPPassword,
		From:     cfg.SMTPFrom,
	})

	forgotPasswordHandler := command.NewForgotPasswordHandler(userRepo, resetRepo, mailer)
	resetPasswordHandler := command.NewResetPasswordHandler(userRepo, resetRepo)
	updateProfileHandler := command.NewUpdateProfileHandler(userRepo)
	changePasswordHandler := command.NewChangePasswordHandler(userRepo)

	appURL := os.Getenv("APP_URL")
	if appURL == "" {
		appURL = "http://localhost:5174"
	}

	// ── gRPC ──────────────────────────────────────────────────────────────────
	grpcHandler := grpchandler.NewHandler(registerHandler, loginHandler, refreshHandler, logoutHandler, getProfileHandler)
	_ = grpcHandler

	grpcSrv := grpc.NewServer()
	// TODO: Uncomment after `make proto`
	// identityv1.RegisterIdentityServiceServer(grpcSrv, grpcHandler)
	reflection.Register(grpcSrv)

	lis, err := net.Listen("tcp", fmt.Sprintf(":%s", cfg.GRPCPort))
	if err != nil {
		log.Fatalf("listen grpc: %v", err)
	}
	go func() {
		log.Printf("identity gRPC listening on :%s", cfg.GRPCPort)
		if err := grpcSrv.Serve(lis); err != nil {
			log.Fatalf("grpc serve: %v", err)
		}
	}()

	// ── HTTP ──────────────────────────────────────────────────────────────────
	httpSrv := &http.Server{
		Addr:         ":" + cfg.HTTPPort,
		Handler:      identityhttp.NewServer(registerHandler, loginHandler, refreshHandler, logoutHandler, getProfileHandler, lookupUserHandler, forgotPasswordHandler, resetPasswordHandler, updateProfileHandler, changePasswordHandler, appURL, jwtSvc, cfg.AdminKey, userRepo, mailer).Handler(),
		ReadTimeout:  10 * time.Second,
		WriteTimeout: 30 * time.Second,
	}
	go func() {
		log.Printf("identity HTTP listening on :%s", cfg.HTTPPort)
		if err := httpSrv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("http serve: %v", err)
		}
	}()

	// ── Shutdown ──────────────────────────────────────────────────────────────
	quit := make(chan os.Signal, 1)
	signal.Notify(quit, syscall.SIGINT, syscall.SIGTERM)
	<-quit

	log.Println("shutting down identity service…")
	grpcSrv.GracefulStop()
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	_ = httpSrv.Shutdown(ctx)
}
