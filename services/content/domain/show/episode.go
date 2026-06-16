package show

import (
	"time"

	"github.com/google/uuid"
)

// EpisodeID uniquely identifies an Episode.
type EpisodeID string

func NewEpisodeID() EpisodeID      { return EpisodeID(uuid.New().String()) }
func (e EpisodeID) String() string { return string(e) }

// EpisodeStatus reflects a video's readiness for playback.
type EpisodeStatus string

const (
	EpisodeDraft      EpisodeStatus = "draft"
	EpisodeProcessing EpisodeStatus = "processing" // transcoding in progress
	EpisodeReady      EpisodeStatus = "ready"       // transcoded, ready to stream
	EpisodeArchived   EpisodeStatus = "archived"
)

// Episode is a streamable unit of content belonging to a Show.
type Episode struct {
	id            EpisodeID
	showID        ShowID
	title         string
	description   string
	seasonNumber  int
	episodeNumber int
	durationMins  int
	videoKey      string        // storage key (not a public URL; streaming service signs it)
	videoKeyHD    string        // HD quality storage key
	videoKeySD    string        // SD quality storage key
	thumbnailURL  string
	introStart    int           // seconds from start where intro begins (0 = no intro)
	introEnd      int           // seconds from start where intro ends
	status        EpisodeStatus
	publishedAt   *time.Time
	createdAt     time.Time
	updatedAt     time.Time
}

func NewEpisode(showID ShowID, title, description string, season, episode, durationMins int, videoKey, thumbnailURL string) (*Episode, error) {
	return NewEpisodeWithQuality(showID, title, description, season, episode, durationMins, videoKey, "", "", thumbnailURL)
}

func NewEpisodeWithQuality(showID ShowID, title, description string, season, episode, durationMins int, videoKey, videoKeyHD, videoKeySD, thumbnailURL string) (*Episode, error) {
	if title == "" {
		return nil, ErrInvalidTitle
	}
	now := time.Now().UTC()
	return &Episode{
		id:            NewEpisodeID(),
		showID:        showID,
		title:         title,
		description:   description,
		seasonNumber:  season,
		episodeNumber: episode,
		durationMins:  durationMins,
		videoKey:      videoKey,
		videoKeyHD:    videoKeyHD,
		videoKeySD:    videoKeySD,
		thumbnailURL:  thumbnailURL,
		status:        EpisodeDraft,
		createdAt:     now,
		updatedAt:     now,
	}, nil
}

func ReconstituteEpisode(
	id EpisodeID,
	showID ShowID,
	title, description string,
	season, episodeNum, durationMins int,
	videoKey, thumbnailURL string,
	introStart, introEnd int,
	status EpisodeStatus,
	publishedAt *time.Time,
	createdAt, updatedAt time.Time,
) *Episode {
	return ReconstituteEpisodeWithQuality(id, showID, title, description, season, episodeNum, durationMins,
		videoKey, "", "", thumbnailURL, introStart, introEnd, status, publishedAt, createdAt, updatedAt)
}

func ReconstituteEpisodeWithQuality(
	id EpisodeID,
	showID ShowID,
	title, description string,
	season, episodeNum, durationMins int,
	videoKey, videoKeyHD, videoKeySD, thumbnailURL string,
	introStart, introEnd int,
	status EpisodeStatus,
	publishedAt *time.Time,
	createdAt, updatedAt time.Time,
) *Episode {
	return &Episode{
		id:            id,
		showID:        showID,
		title:         title,
		description:   description,
		seasonNumber:  season,
		episodeNumber: episodeNum,
		durationMins:  durationMins,
		videoKey:      videoKey,
		videoKeyHD:    videoKeyHD,
		videoKeySD:    videoKeySD,
		thumbnailURL:  thumbnailURL,
		introStart:    introStart,
		introEnd:      introEnd,
		status:        status,
		publishedAt:   publishedAt,
		createdAt:     createdAt,
		updatedAt:     updatedAt,
	}
}

// UpdateDetails edits the mutable fields of an episode.
func (e *Episode) UpdateDetails(title, description string, durationMins int, videoKey, thumbnailURL string) error {
	return e.UpdateDetailsWithQuality(title, description, durationMins, videoKey, e.videoKeyHD, e.videoKeySD, thumbnailURL)
}

// UpdateDetailsWithQuality edits the mutable fields of an episode including quality-specific video keys.
func (e *Episode) UpdateDetailsWithQuality(title, description string, durationMins int, videoKey, videoKeyHD, videoKeySD, thumbnailURL string) error {
	if title == "" {
		return ErrInvalidTitle
	}
	e.title = title
	e.description = description
	e.durationMins = durationMins
	e.videoKey = videoKey
	e.videoKeyHD = videoKeyHD
	e.videoKeySD = videoKeySD
	e.thumbnailURL = thumbnailURL
	e.updatedAt = time.Now().UTC()
	return nil
}

func (e *Episode) MarkReady() {
	e.status = EpisodeReady
	now := time.Now().UTC()
	e.publishedAt = &now
	e.updatedAt = now
}

func (e *Episode) MarkProcessing() {
	e.status = EpisodeProcessing
	e.updatedAt = time.Now().UTC()
}

func (e *Episode) ID() EpisodeID           { return e.id }
func (e *Episode) ShowID() ShowID          { return e.showID }
func (e *Episode) Title() string           { return e.title }
func (e *Episode) Description() string     { return e.description }
func (e *Episode) SeasonNumber() int       { return e.seasonNumber }
func (e *Episode) EpisodeNumber() int      { return e.episodeNumber }
func (e *Episode) DurationMins() int       { return e.durationMins }
func (e *Episode) VideoKey() string        { return e.videoKey }
func (e *Episode) VideoKeyHD() string      { return e.videoKeyHD }
func (e *Episode) VideoKeySD() string      { return e.videoKeySD }
func (e *Episode) ThumbnailURL() string    { return e.thumbnailURL }
func (e *Episode) IntroStart() int         { return e.introStart }
func (e *Episode) IntroEnd() int           { return e.introEnd }
func (e *Episode) SetIntro(start, end int) { e.introStart = start; e.introEnd = end; e.updatedAt = time.Now().UTC() }
func (e *Episode) Status() EpisodeStatus   { return e.status }
func (e *Episode) PublishedAt() *time.Time { return e.publishedAt }
func (e *Episode) CreatedAt() time.Time    { return e.createdAt }
func (e *Episode) UpdatedAt() time.Time    { return e.updatedAt }
func (e *Episode) IsPlayable() bool        { return e.status == EpisodeReady }
