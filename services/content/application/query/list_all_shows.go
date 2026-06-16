package query

import (
	"context"
	"time"

	"github.com/lukemakhanu/juno_stream/services/content/domain/show"
)

// AdminShowSummary includes status so the back office can show drafts/archived.
type AdminShowSummary struct {
	ID           string
	Type         string
	Title        string
	Tagline      string
	Genres       []string
	Year         int
	AgeRating    string
	PosterURL    string
	Status       string
	IsFeatured   bool
	EpisodeCount int
	CreatedAt    time.Time
}

type ListAllShowsHandler struct {
	shows    show.Repository
	episodes show.EpisodeRepository
}

func NewListAllShowsHandler(shows show.Repository, episodes show.EpisodeRepository) *ListAllShowsHandler {
	return &ListAllShowsHandler{shows: shows, episodes: episodes}
}

func (h *ListAllShowsHandler) Handle(ctx context.Context) ([]AdminShowSummary, error) {
	list, err := h.shows.FindAll(ctx, 500, 0)
	if err != nil {
		return nil, err
	}
	result := make([]AdminShowSummary, 0, len(list))
	for _, s := range list {
		count, _ := h.episodes.CountByShowID(ctx, s.ID())
		result = append(result, AdminShowSummary{
			ID:           s.ID().String(),
			Type:         string(s.Type()),
			Title:        s.Title(),
			Tagline:      s.Tagline(),
			Genres:       s.Genres(),
			Year:         s.Year(),
			AgeRating:    s.AgeRating(),
			PosterURL:    s.PosterURL(),
			Status:       string(s.Status()),
			IsFeatured:   s.IsFeatured(),
			EpisodeCount: count,
			CreatedAt:    s.CreatedAt(),
		})
	}
	return result, nil
}
