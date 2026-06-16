package command

import (
	"context"

	"github.com/lukemakhanu/juno_stream/services/content/domain/show"
)

type AddEpisodeCommand struct {
	ShowID        string
	Title         string
	Description   string
	SeasonNumber  int
	EpisodeNumber int
	DurationMins  int
	VideoKey      string // storage key; streaming service generates signed URL on demand
	VideoKeyHD    string // HD quality storage key
	VideoKeySD    string // SD quality storage key
	ThumbnailURL  string
}

type AddEpisodeResult struct {
	EpisodeID string
}

type AddEpisodeHandler struct {
	shows    show.Repository
	episodes show.EpisodeRepository
}

func NewAddEpisodeHandler(shows show.Repository, episodes show.EpisodeRepository) *AddEpisodeHandler {
	return &AddEpisodeHandler{shows: shows, episodes: episodes}
}

func (h *AddEpisodeHandler) Handle(ctx context.Context, cmd AddEpisodeCommand) (*AddEpisodeResult, error) {
	s, err := h.shows.FindByID(ctx, show.ShowID(cmd.ShowID))
	if err != nil {
		return nil, err
	}

	ep, err := show.NewEpisodeWithQuality(
		s.ID(),
		cmd.Title, cmd.Description,
		cmd.SeasonNumber, cmd.EpisodeNumber, cmd.DurationMins,
		cmd.VideoKey, cmd.VideoKeyHD, cmd.VideoKeySD, cmd.ThumbnailURL,
	)
	if err != nil {
		return nil, err
	}

	if err := h.episodes.Save(ctx, ep); err != nil {
		return nil, err
	}

	return &AddEpisodeResult{EpisodeID: ep.ID().String()}, nil
}

// MarkEpisodeReady transitions an episode from processing → ready.
type MarkEpisodeReadyCommand struct {
	EpisodeID string
}

type MarkEpisodeReadyHandler struct {
	episodes show.EpisodeRepository
}

func NewMarkEpisodeReadyHandler(episodes show.EpisodeRepository) *MarkEpisodeReadyHandler {
	return &MarkEpisodeReadyHandler{episodes: episodes}
}

func (h *MarkEpisodeReadyHandler) Handle(ctx context.Context, cmd MarkEpisodeReadyCommand) error {
	ep, err := h.episodes.FindByID(ctx, show.EpisodeID(cmd.EpisodeID))
	if err != nil {
		return err
	}
	ep.MarkReady()
	return h.episodes.Update(ctx, ep)
}
