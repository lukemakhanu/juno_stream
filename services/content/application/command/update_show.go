package command

import (
	"context"

	"github.com/lukemakhanu/juno_stream/services/content/domain/show"
)

type UpdateShowCommand struct {
	ShowID      string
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

type UpdateShowHandler struct{ shows show.Repository }

func NewUpdateShowHandler(shows show.Repository) *UpdateShowHandler {
	return &UpdateShowHandler{shows: shows}
}

func (h *UpdateShowHandler) Handle(ctx context.Context, cmd UpdateShowCommand) error {
	s, err := h.shows.FindByID(ctx, show.ShowID(cmd.ShowID))
	if err != nil {
		return err
	}
	if err := s.UpdateMetadata(show.ShowType(cmd.ShowType), cmd.Title, cmd.Tagline, cmd.Description, cmd.Genres, cmd.Year, cmd.AgeRating, cmd.Director, cmd.Cast); err != nil {
		return err
	}
	s.SetMedia(cmd.PosterURL, cmd.BannerURL, cmd.TrailerURL)
	return h.shows.Update(ctx, s)
}
