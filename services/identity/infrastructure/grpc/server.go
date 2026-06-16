// Package grpc wires the application layer to the gRPC transport.
//
// Setup steps after first clone:
//  1. Run `make proto` to generate proto/gen/identity/v1/
//  2. Uncomment the embedded field and import below.
//  3. In cmd/server/main.go, uncomment identityv1.RegisterIdentityServiceServer.
package grpc

import (
	"context"

	"google.golang.org/grpc/codes"
	"google.golang.org/grpc/status"

	"github.com/lukemakhanu/juno_stream/services/identity/application/command"
	"github.com/lukemakhanu/juno_stream/services/identity/application/query"
	appErr "github.com/lukemakhanu/juno_stream/internal/shared/errors"
	"github.com/lukemakhanu/juno_stream/services/identity/domain/user"
	"github.com/lukemakhanu/juno_stream/services/identity/domain/session"
)

// Handler implements identityv1.IdentityServiceServer.
// After `make proto`, add the embed:
//
//	identityv1.UnimplementedIdentityServiceServer
type Handler struct {
	register   *command.RegisterUserHandler
	login      *command.LoginUserHandler
	refresh    *command.RefreshTokenHandler
	logout     *command.LogoutUserHandler
	getProfile *query.GetUserProfileHandler
}

func NewHandler(
	reg    *command.RegisterUserHandler,
	login  *command.LoginUserHandler,
	ref    *command.RefreshTokenHandler,
	logout *command.LogoutUserHandler,
	prof   *query.GetUserProfileHandler,
) *Handler {
	return &Handler{
		register:   reg,
		login:      login,
		refresh:    ref,
		logout:     logout,
		getProfile: prof,
	}
}

// ── Handlers (signatures match what protoc-gen-go-grpc generates) ─────────────
// After `make proto`, replace the placeholder types with *identityv1.XxxRequest/Response.

func (h *Handler) RegisterUser(ctx context.Context, firstName, lastName, email, password string) (string, string, error) {
	result, err := h.register.Handle(ctx, command.RegisterUserCommand{
		FirstName: firstName,
		LastName:  lastName,
		Email:     email,
		Password:  password,
	})
	if err != nil {
		return "", "", mapError(err)
	}
	return result.UserID, result.Email, nil
}

func (h *Handler) LoginUser(ctx context.Context, email, password, userAgent, ipAddress string) (*command.LoginUserResult, error) {
	result, err := h.login.Handle(ctx, command.LoginUserCommand{
		Email:     email,
		Password:  password,
		UserAgent: userAgent,
		IPAddress: ipAddress,
	})
	if err != nil {
		return nil, mapError(err)
	}
	return result, nil
}

func (h *Handler) RefreshToken(ctx context.Context, refreshToken string) (*command.RefreshTokenResult, error) {
	result, err := h.refresh.Handle(ctx, command.RefreshTokenCommand{RefreshToken: refreshToken})
	if err != nil {
		return nil, mapError(err)
	}
	return result, nil
}

func (h *Handler) LogoutUser(ctx context.Context, refreshToken string) error {
	return mapError(h.logout.Handle(ctx, command.LogoutUserCommand{RefreshToken: refreshToken}))
}

func (h *Handler) GetUserProfile(ctx context.Context, userID string) (*query.UserProfileResult, error) {
	result, err := h.getProfile.Handle(ctx, query.GetUserProfileQuery{UserID: userID})
	if err != nil {
		return nil, mapError(err)
	}
	return result, nil
}

// mapError converts domain/application errors to gRPC status errors.
func mapError(err error) error {
	if err == nil {
		return nil
	}
	switch {
	case appErr.IsNotFound(err),
		err == user.ErrNotFound,
		err == session.ErrNotFound:
		return status.Error(codes.NotFound, err.Error())
	case appErr.IsConflict(err),
		err == user.ErrEmailAlreadyExists:
		return status.Error(codes.AlreadyExists, err.Error())
	case appErr.IsValidation(err),
		err == user.ErrInvalidEmail,
		err == user.ErrInvalidName,
		err == user.ErrPasswordTooShort:
		return status.Error(codes.InvalidArgument, err.Error())
	case appErr.IsUnauthorized(err),
		err == user.ErrInvalidCredentials,
		err == user.ErrUserNotActive,
		err == session.ErrExpired:
		return status.Error(codes.Unauthenticated, err.Error())
	default:
		return status.Error(codes.Internal, "internal error")
	}
}
