package domain

import "time"

// DomainEvent is the base interface for all domain events across services.
type DomainEvent interface {
	EventName() string
	OccurredAt() time.Time
}
