package command

import (
	"context"

	"github.com/lukemakhanu/juno_stream/services/content/domain/show"
)

type PublishShowCommand struct {
	ShowID   string
	Featured bool
}

type PublishShowHandler struct {
	shows show.Repository
}

func NewPublishShowHandler(shows show.Repository) *PublishShowHandler {
	return &PublishShowHandler{shows: shows}
}

func (h *PublishShowHandler) Handle(ctx context.Context, cmd PublishShowCommand) error {
	s, err := h.shows.FindByID(ctx, show.ShowID(cmd.ShowID))
	if err != nil {
		return err
	}

	if err := s.Publish(); err != nil {
		return err
	}

	if cmd.Featured {
		s.Feature()
	}

	return h.shows.Update(ctx, s)
}

// ── Update media ───────────────────────────────────────────────────────────────

type SetShowMediaCommand struct {
	ShowID     string
	PosterURL  string
	BannerURL  string
	TrailerURL string
}

type SetShowMediaHandler struct {
	shows show.Repository
}

func NewSetShowMediaHandler(shows show.Repository) *SetShowMediaHandler {
	return &SetShowMediaHandler{shows: shows}
}

func (h *SetShowMediaHandler) Handle(ctx context.Context, cmd SetShowMediaCommand) error {
	s, err := h.shows.FindByID(ctx, show.ShowID(cmd.ShowID))
	if err != nil {
		return err
	}
	s.SetMedia(cmd.PosterURL, cmd.BannerURL, cmd.TrailerURL)
	return h.shows.Update(ctx, s)
}
