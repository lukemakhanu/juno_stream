package query

import (
	"context"
	"time"

	"github.com/lukemakhanu/juno_stream/services/content/domain/show"
)

// ── Show detail ───────────────────────────────────────────────────────────────

type GetShowQuery struct {
	ShowID string
}

type EpisodeView struct {
	ID            string
	Title         string
	Description   string
	SeasonNumber  int
	EpisodeNumber int
	DurationMins  int
	VideoKey      string
	VideoKeyHD    string
	VideoKeySD    string
	ThumbnailURL  string
	Status        string
	PublishedAt   *time.Time
}

type ShowDetailView struct {
	ID           string
	Type         string
	Title        string
	Tagline      string
	Description  string
	Genres       []string
	Year         int
	AgeRating    string
	Director     string
	Cast         []string
	PosterURL    string
	BannerURL    string
	TrailerURL   string
	IsFeatured   bool
	Status       string
	EpisodeCount int
	Episodes     []EpisodeView
}

type GetShowHandler struct {
	shows    show.Repository
	episodes show.EpisodeRepository
}

func NewGetShowHandler(shows show.Repository, episodes show.EpisodeRepository) *GetShowHandler {
	return &GetShowHandler{shows: shows, episodes: episodes}
}

func (h *GetShowHandler) Handle(ctx context.Context, q GetShowQuery) (*ShowDetailView, error) {
	s, err := h.shows.FindByID(ctx, show.ShowID(q.ShowID))
	if err != nil {
		return nil, err
	}

	eps, err := h.episodes.FindByShowID(ctx, s.ID())
	if err != nil {
		return nil, err
	}

	view := &ShowDetailView{
		ID:           s.ID().String(),
		Type:         string(s.Type()),
		Title:        s.Title(),
		Tagline:      s.Tagline(),
		Description:  s.Description(),
		Genres:       s.Genres(),
		Year:         s.Year(),
		AgeRating:    s.AgeRating(),
		Director:     s.Director(),
		Cast:         s.Cast(),
		PosterURL:    s.PosterURL(),
		BannerURL:    s.BannerURL(),
		TrailerURL:   s.TrailerURL(),
		IsFeatured:   s.IsFeatured(),
		Status:       string(s.Status()),
		EpisodeCount: len(eps),
	}

	for _, ep := range eps {
		view.Episodes = append(view.Episodes, EpisodeView{
			ID:            ep.ID().String(),
			Title:         ep.Title(),
			Description:   ep.Description(),
			SeasonNumber:  ep.SeasonNumber(),
			EpisodeNumber: ep.EpisodeNumber(),
			DurationMins:  ep.DurationMins(),
			VideoKey:      ep.VideoKey(),
			VideoKeyHD:    ep.VideoKeyHD(),
			VideoKeySD:    ep.VideoKeySD(),
			ThumbnailURL:  ep.ThumbnailURL(),
			Status:        string(ep.Status()),
			PublishedAt:   ep.PublishedAt(),
		})
	}

	return view, nil
}
