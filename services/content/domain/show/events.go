package show

import "time"

// Published is raised when a show is made visible to subscribers.
type Published struct {
	showID string
	title  string
	at     time.Time
}

func (e *Published) EventName() string     { return "content.show.published" }
func (e *Published) OccurredAt() time.Time { return e.at }
func (e *Published) ShowID() string        { return e.showID }
func (e *Published) Title() string         { return e.title }

// EpisodeAdded is raised when a new episode is attached to a show.
type EpisodeAdded struct {
	showID    string
	episodeID string
	title     string
	at        time.Time
}

func (e *EpisodeAdded) EventName() string     { return "content.episode.added" }
func (e *EpisodeAdded) OccurredAt() time.Time { return e.at }
func (e *EpisodeAdded) ShowID() string        { return e.showID }
func (e *EpisodeAdded) EpisodeID() string     { return e.episodeID }
