package query

import (
	"context"

	"github.com/lukemakhanu/juno_stream/services/content/domain/show"
)

type GetEpisodeQuery struct {
	EpisodeID string
}

type EpisodeDetailView struct {
	ID            string
	ShowID        string
	ShowTitle     string
	Title         string
	Description   string
	SeasonNumber  int
	EpisodeNumber int
	DurationMins  int
	ThumbnailURL  string
	StreamURL     string // video_key — a playable URL entered by the admin
	StreamURLHD   string // video_key_hd — HD quality stream URL
	StreamURLSD   string // video_key_sd — SD quality stream URL
	IntroStart    int
	IntroEnd      int
	Status        string
	PrevEpisodeID string
	NextEpisodeID string
}

type GetEpisodeHandler struct {
	shows    show.Repository
	episodes show.EpisodeRepository
}

func NewGetEpisodeHandler(shows show.Repository, episodes show.EpisodeRepository) *GetEpisodeHandler {
	return &GetEpisodeHandler{shows: shows, episodes: episodes}
}

func (h *GetEpisodeHandler) Handle(ctx context.Context, q GetEpisodeQuery) (*EpisodeDetailView, error) {
	ep, err := h.episodes.FindByID(ctx, show.EpisodeID(q.EpisodeID))
	if err != nil {
		return nil, err
	}

	s, err := h.shows.FindByID(ctx, ep.ShowID())
	if err != nil {
		return nil, err
	}

	siblings, err := h.episodes.FindByShowID(ctx, ep.ShowID())
	if err != nil {
		return nil, err
	}

	view := &EpisodeDetailView{
		ID:            ep.ID().String(),
		ShowID:        s.ID().String(),
		ShowTitle:     s.Title(),
		Title:         ep.Title(),
		Description:   ep.Description(),
		SeasonNumber:  ep.SeasonNumber(),
		EpisodeNumber: ep.EpisodeNumber(),
		DurationMins:  ep.DurationMins(),
		ThumbnailURL:  ep.ThumbnailURL(),
		StreamURL:     ep.VideoKey(),
		StreamURLHD:   ep.VideoKeyHD(),
		StreamURLSD:   ep.VideoKeySD(),
		IntroStart:    ep.IntroStart(),
		IntroEnd:      ep.IntroEnd(),
		Status:        string(ep.Status()),
	}

	// Find prev/next within same season by episode number
	for _, sib := range siblings {
		if sib.SeasonNumber() == ep.SeasonNumber() && sib.Status() == show.EpisodeReady {
			if sib.EpisodeNumber() == ep.EpisodeNumber()-1 {
				view.PrevEpisodeID = sib.ID().String()
			}
			if sib.EpisodeNumber() == ep.EpisodeNumber()+1 {
				view.NextEpisodeID = sib.ID().String()
			}
		}
	}

	return view, nil
}
