package command

import (
	"context"

	"github.com/lukemakhanu/juno_stream/services/content/domain/show"
)

type UpdateEpisodeCommand struct {
	EpisodeID    string
	Title        string
	Description  string
	DurationMins int
	VideoKey     string
	ThumbnailURL string
	IntroStart   int
	IntroEnd     int
}

type UpdateEpisodeHandler struct{ episodes show.EpisodeRepository }

func NewUpdateEpisodeHandler(episodes show.EpisodeRepository) *UpdateEpisodeHandler {
	return &UpdateEpisodeHandler{episodes: episodes}
}

func (h *UpdateEpisodeHandler) Handle(ctx context.Context, cmd UpdateEpisodeCommand) error {
	ep, err := h.episodes.FindByID(ctx, show.EpisodeID(cmd.EpisodeID))
	if err != nil {
		return err
	}
	if err := ep.UpdateDetails(cmd.Title, cmd.Description, cmd.DurationMins, cmd.VideoKey, cmd.ThumbnailURL); err != nil {
		return err
	}
	ep.SetIntro(cmd.IntroStart, cmd.IntroEnd)
	return h.episodes.Update(ctx, ep)
}
