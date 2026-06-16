package query

import (
	"context"

	"github.com/lukemakhanu/juno_stream/services/content/domain/show"
)

// ShowSummary is the lightweight view used in carousels and search results.
type ShowSummary struct {
	ID           string
	Type         string
	Title        string
	Tagline      string
	Genres       []string
	Year         int
	AgeRating    string
	PosterURL    string
	BannerURL    string
	EpisodeCount int
	IsFeatured   bool
}

// ── Featured shows (hero spotlight) ──────────────────────────────────────────

type ListFeaturedHandler struct {
	shows    show.Repository
	episodes show.EpisodeRepository
}

func NewListFeaturedHandler(shows show.Repository, episodes show.EpisodeRepository) *ListFeaturedHandler {
	return &ListFeaturedHandler{shows: shows, episodes: episodes}
}

func (h *ListFeaturedHandler) Handle(ctx context.Context) ([]ShowSummary, error) {
	list, err := h.shows.FindFeatured(ctx)
	if err != nil {
		return nil, err
	}
	return h.toSummaries(ctx, list)
}

// ── Paginated catalogue ───────────────────────────────────────────────────────

type ListShowsQuery struct {
	Genre     string // empty = all
	ShowType  string // "movie" | "series" | ""
	YearFrom  int
	YearTo    int
	AgeRating string // empty = all
	Limit     int
	Offset    int
}

type ListShowsHandler struct {
	shows    show.Repository
	episodes show.EpisodeRepository
}

func NewListShowsHandler(shows show.Repository, episodes show.EpisodeRepository) *ListShowsHandler {
	return &ListShowsHandler{shows: shows, episodes: episodes}
}

func (h *ListShowsHandler) Handle(ctx context.Context, q ListShowsQuery) ([]ShowSummary, error) {
	if q.Limit <= 0 {
		q.Limit = 20
	}
	list, err := h.shows.FindFiltered(ctx, show.ShowFilter{
		Genre:     q.Genre,
		ShowType:  q.ShowType,
		YearFrom:  q.YearFrom,
		YearTo:    q.YearTo,
		AgeRating: q.AgeRating,
		Limit:     q.Limit,
		Offset:    q.Offset,
	})
	if err != nil {
		return nil, err
	}
	return h.toSummaries(ctx, list)
}

// ── Search ────────────────────────────────────────────────────────────────────

type SearchShowsQuery struct {
	Query string
	Limit int
}

type SearchShowsHandler struct {
	shows    show.Repository
	episodes show.EpisodeRepository
}

func NewSearchShowsHandler(shows show.Repository, episodes show.EpisodeRepository) *SearchShowsHandler {
	return &SearchShowsHandler{shows: shows, episodes: episodes}
}

func (h *SearchShowsHandler) Handle(ctx context.Context, q SearchShowsQuery) ([]ShowSummary, error) {
	if q.Limit <= 0 {
		q.Limit = 20
	}
	list, err := h.shows.Search(ctx, q.Query, q.Limit)
	if err != nil {
		return nil, err
	}
	return h.toSummaries(ctx, list)
}

// ── Shared helper ─────────────────────────────────────────────────────────────

func (h *ListShowsHandler) toSummaries(ctx context.Context, shows []*show.Show) ([]ShowSummary, error) {
	result := make([]ShowSummary, 0, len(shows))
	for _, s := range shows {
		count, _ := h.episodes.CountByShowID(ctx, s.ID())
		result = append(result, ShowSummary{
			ID:           s.ID().String(),
			Type:         string(s.Type()),
			Title:        s.Title(),
			Tagline:      s.Tagline(),
			Genres:       s.Genres(),
			Year:         s.Year(),
			AgeRating:    s.AgeRating(),
			PosterURL:    s.PosterURL(),
			BannerURL:    s.BannerURL(),
			EpisodeCount: count,
			IsFeatured:   s.IsFeatured(),
		})
	}
	return result, nil
}

func (h *ListFeaturedHandler) toSummaries(ctx context.Context, shows []*show.Show) ([]ShowSummary, error) {
	result := make([]ShowSummary, 0, len(shows))
	for _, s := range shows {
		count, _ := h.episodes.CountByShowID(ctx, s.ID())
		result = append(result, ShowSummary{
			ID:           s.ID().String(),
			Title:        s.Title(),
			Tagline:      s.Tagline(),
			Genres:       s.Genres(),
			Year:         s.Year(),
			AgeRating:    s.AgeRating(),
			PosterURL:    s.PosterURL(),
			BannerURL:    s.BannerURL(),
			EpisodeCount: count,
			IsFeatured:   true,
		})
	}
	return result, nil
}

func (h *SearchShowsHandler) toSummaries(ctx context.Context, shows []*show.Show) ([]ShowSummary, error) {
	result := make([]ShowSummary, 0, len(shows))
	for _, s := range shows {
		count, _ := h.episodes.CountByShowID(ctx, s.ID())
		result = append(result, ShowSummary{
			ID:           s.ID().String(),
			Type:         string(s.Type()),
			Title:        s.Title(),
			Tagline:      s.Tagline(),
			Genres:       s.Genres(),
			Year:         s.Year(),
			AgeRating:    s.AgeRating(),
			PosterURL:    s.PosterURL(),
			BannerURL:    s.BannerURL(),
			EpisodeCount: count,
			IsFeatured:   s.IsFeatured(),
		})
	}
	return result, nil
}

// ── Similar shows ─────────────────────────────────────────────────────────────

type FindSimilarQuery struct {
	ExcludeID string
	Genres    []string
	Limit     int
}

type FindSimilarHandler struct {
	shows    show.Repository
	episodes show.EpisodeRepository
}

func NewFindSimilarHandler(shows show.Repository, episodes show.EpisodeRepository) *FindSimilarHandler {
	return &FindSimilarHandler{shows: shows, episodes: episodes}
}

func (h *FindSimilarHandler) Handle(ctx context.Context, q FindSimilarQuery) ([]ShowSummary, error) {
	if q.Limit <= 0 {
		q.Limit = 8
	}
	list, err := h.shows.FindSimilar(ctx, q.ExcludeID, q.Genres, q.Limit)
	if err != nil {
		return nil, err
	}
	result := make([]ShowSummary, 0, len(list))
	for _, s := range list {
		count, _ := h.episodes.CountByShowID(ctx, s.ID())
		result = append(result, ShowSummary{
			ID:           s.ID().String(),
			Type:         string(s.Type()),
			Title:        s.Title(),
			Tagline:      s.Tagline(),
			Genres:       s.Genres(),
			Year:         s.Year(),
			AgeRating:    s.AgeRating(),
			PosterURL:    s.PosterURL(),
			BannerURL:    s.BannerURL(),
			EpisodeCount: count,
			IsFeatured:   s.IsFeatured(),
		})
	}
	return result, nil
}
