package show

import "errors"

var (
	ErrNotFound         = errors.New("show not found")
	ErrAlreadyPublished = errors.New("show is already published")
	ErrNoPoster         = errors.New("a poster image is required before publishing")
	ErrInvalidTitle     = errors.New("title is required")
	ErrEpisodeNotFound  = errors.New("episode not found")
)
