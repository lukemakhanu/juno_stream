package command

import (
	"context"

	"github.com/lukemakhanu/juno_stream/services/content/domain/show"
)

type CreateShowCommand struct {
	ShowType    string
	Title       string
	Tagline     string
	Description string
	Genres      []string
	Year        int
	AgeRating   string
	Director    string
	Cast        []string
	PosterURL   string
	BannerURL   string
	TrailerURL  string
}

type CreateShowResult struct {
	ShowID string
}

type CreateShowHandler struct {
	shows show.Repository
}

func NewCreateShowHandler(shows show.Repository) *CreateShowHandler {
	return &CreateShowHandler{shows: shows}
}

func (h *CreateShowHandler) Handle(ctx context.Context, cmd CreateShowCommand) (*CreateShowResult, error) {
	s, err := show.Create(show.ShowType(cmd.ShowType), cmd.Title, cmd.Tagline, cmd.Description, cmd.Genres, cmd.Year, cmd.AgeRating, cmd.Director, cmd.Cast)
	if err != nil {
		return nil, err
	}

	if cmd.PosterURL != "" || cmd.BannerURL != "" {
		s.SetMedia(cmd.PosterURL, cmd.BannerURL, cmd.TrailerURL)
	}

	if err := h.shows.Save(ctx, s); err != nil {
		return nil, err
	}

	return &CreateShowResult{ShowID: s.ID().String()}, nil
}
