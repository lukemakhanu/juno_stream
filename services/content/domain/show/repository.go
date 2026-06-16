package show

import "context"

// RatingRepository persists show ratings.
type RatingRepository interface {
	UpsertRating(ctx context.Context, showID, userID, displayName string, stars int, review string) error
	GetSummary(ctx context.Context, showID string) (avgStars float64, count int, err error)
	GetUserRating(ctx context.Context, showID, userID string) (stars int, review string, found bool, err error)
}

// ShowFilter holds optional constraints for browsing the published catalogue.
type ShowFilter struct {
	Genre     string // empty = any
	ShowType  string // "movie" | "series" | ""
	YearFrom  int    // 0 = no lower bound
	YearTo    int    // 0 = no upper bound
	AgeRating string // empty = any
	Limit     int
	Offset    int
}

// Repository persists Show aggregates.
type Repository interface {
	Save(ctx context.Context, s *Show) error
	Update(ctx context.Context, s *Show) error
	FindByID(ctx context.Context, id ShowID) (*Show, error)
	FindAll(ctx context.Context, limit, offset int) ([]*Show, error)
	FindPublished(ctx context.Context, limit, offset int) ([]*Show, error)
	FindFeatured(ctx context.Context) ([]*Show, error)
	FindByGenre(ctx context.Context, genre string, limit, offset int) ([]*Show, error)
	FindFiltered(ctx context.Context, f ShowFilter) ([]*Show, error)
	Search(ctx context.Context, query string, limit int) ([]*Show, error)
	FindSimilar(ctx context.Context, excludeID string, genres []string, limit int) ([]*Show, error)
	CountPublished(ctx context.Context) (int, error)
}

// EpisodeRepository persists Episodes independently of their parent Show.
type EpisodeRepository interface {
	Save(ctx context.Context, e *Episode) error
	Update(ctx context.Context, e *Episode) error
	FindByID(ctx context.Context, id EpisodeID) (*Episode, error)
	FindByShowID(ctx context.Context, showID ShowID) ([]*Episode, error)
	CountByShowID(ctx context.Context, showID ShowID) (int, error)
}
