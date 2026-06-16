package show

import (
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/lukemakhanu/juno_stream/internal/shared/domain"
)

// ShowID uniquely identifies a Show.
type ShowID string

func NewShowID() ShowID         { return ShowID(uuid.New().String()) }
func (s ShowID) String() string { return string(s) }

// ShowStatus tracks editorial state (not visibility to subscribers).
type ShowStatus string

const (
	StatusDraft     ShowStatus = "draft"
	StatusPublished ShowStatus = "published"
	StatusArchived  ShowStatus = "archived"
)

// ShowType distinguishes a single-film from a multi-episode production.
type ShowType string

const (
	ShowTypeSeries ShowType = "series"
	ShowTypeMovie  ShowType = "movie"
)

// Show is the aggregate root for the content bounded context.
// It owns metadata about a theatrical production.
// Episodes are a separate entity loaded independently.
type Show struct {
	id           ShowID
	showType     ShowType // "movie" | "series"
	title        string
	tagline      string   // short hook: "A story of betrayal and redemption"
	description  string
	genres       []string // e.g. ["Drama", "Musical"]
	year         int
	ageRating    string   // "PG", "PG-13", "R", "G"
	director     string
	cast         []string
	posterURL    string   // portrait image (2:3), required to publish
	bannerURL    string   // landscape hero image (16:9)
	trailerURL   string   // optional
	featured     bool     // pinned in hero spotlight rotation
	status       ShowStatus
	createdAt    time.Time
	updatedAt    time.Time
	events       []domain.DomainEvent
}

// Create initialises a new Show in draft state.
func Create(showType ShowType, title, tagline, description string, genres []string, year int, ageRating, director string, cast []string) (*Show, error) {
	title = strings.TrimSpace(title)
	if title == "" {
		return nil, ErrInvalidTitle
	}
	if showType == "" {
		showType = ShowTypeSeries
	}
	now := time.Now().UTC()
	return &Show{
		id:          NewShowID(),
		showType:    showType,
		title:       title,
		tagline:     tagline,
		description: description,
		genres:      genres,
		year:        year,
		ageRating:   ageRating,
		director:    director,
		cast:        cast,
		status:      StatusDraft,
		createdAt:   now,
		updatedAt:   now,
	}, nil
}

// Reconstitute rebuilds a Show from persisted data.
func Reconstitute(
	id ShowID,
	showType ShowType,
	title, tagline, description string,
	genres []string,
	year int,
	ageRating, director string,
	cast []string,
	posterURL, bannerURL, trailerURL string,
	featured bool,
	status ShowStatus,
	createdAt, updatedAt time.Time,
) *Show {
	if showType == "" {
		showType = ShowTypeSeries
	}
	return &Show{
		id: id, showType: showType,
		title: title, tagline: tagline, description: description,
		genres: genres, year: year, ageRating: ageRating,
		director: director, cast: cast,
		posterURL: posterURL, bannerURL: bannerURL, trailerURL: trailerURL,
		featured: featured, status: status,
		createdAt: createdAt, updatedAt: updatedAt,
	}
}

// UpdateMetadata replaces all editable metadata fields.
func (s *Show) UpdateMetadata(showType ShowType, title, tagline, description string, genres []string, year int, ageRating, director string, cast []string) error {
	title = strings.TrimSpace(title)
	if title == "" {
		return ErrInvalidTitle
	}
	if showType != "" {
		s.showType = showType
	}
	s.title = title
	s.tagline = tagline
	s.description = description
	s.genres = genres
	s.year = year
	s.ageRating = ageRating
	s.director = director
	s.cast = cast
	s.updatedAt = time.Now().UTC()
	return nil
}

// SetMedia attaches the visual assets to the show.
func (s *Show) SetMedia(posterURL, bannerURL, trailerURL string) {
	s.posterURL = posterURL
	s.bannerURL = bannerURL
	s.trailerURL = trailerURL
	s.updatedAt = time.Now().UTC()
}

// Publish makes the show visible to subscribers. Requires a poster image.
func (s *Show) Publish() error {
	if s.status == StatusPublished {
		return ErrAlreadyPublished
	}
	if s.posterURL == "" {
		return ErrNoPoster
	}
	s.status = StatusPublished
	s.updatedAt = time.Now().UTC()
	s.record(&Published{showID: s.id.String(), title: s.title, at: s.updatedAt})
	return nil
}

// Feature pins this show to the hero spotlight rotation.
func (s *Show) Feature()   { s.featured = true; s.updatedAt = time.Now().UTC() }
func (s *Show) Unfeature() { s.featured = false; s.updatedAt = time.Now().UTC() }

func (s *Show) Archive() { s.status = StatusArchived; s.updatedAt = time.Now().UTC() }

// ── Getters ───────────────────────────────────────────────────────────────────

func (s *Show) ID() ShowID          { return s.id }
func (s *Show) Type() ShowType      { return s.showType }
func (s *Show) Title() string       { return s.title }
func (s *Show) Tagline() string     { return s.tagline }
func (s *Show) Description() string { return s.description }
func (s *Show) Genres() []string    { return s.genres }
func (s *Show) Year() int           { return s.year }
func (s *Show) AgeRating() string   { return s.ageRating }
func (s *Show) Director() string    { return s.director }
func (s *Show) Cast() []string      { return s.cast }
func (s *Show) PosterURL() string   { return s.posterURL }
func (s *Show) BannerURL() string   { return s.bannerURL }
func (s *Show) TrailerURL() string  { return s.trailerURL }
func (s *Show) IsFeatured() bool    { return s.featured }
func (s *Show) Status() ShowStatus  { return s.status }
func (s *Show) CreatedAt() time.Time { return s.createdAt }
func (s *Show) UpdatedAt() time.Time { return s.updatedAt }

func (s *Show) Events() []domain.DomainEvent { return s.events }
func (s *Show) ClearEvents()                 { s.events = nil }
func (s *Show) record(e domain.DomainEvent)  { s.events = append(s.events, e) }
