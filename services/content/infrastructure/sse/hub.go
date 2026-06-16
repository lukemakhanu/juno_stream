// Package sse manages Server-Sent Event connections for the content service.
//
// Architecture: every backend instance has one Hub. When a show is published,
// the handler fires pg_notify('content_events', payload). A dedicated listener
// connection (postgres/listener.go) receives that notification on every running
// instance and calls Hub.Broadcast(). This means horizontal scaling works
// automatically — no Redis required.
package sse

import (
	"encoding/json"
	"sync"

	"github.com/google/uuid"
)

// ContentEvent is the payload sent to browser clients over the SSE stream.
type ContentEvent struct {
	Type      string `json:"type"`                // "new_show"
	ShowID    string `json:"show_id"`
	Title     string `json:"title"`
	Tagline   string `json:"tagline,omitempty"`
	PosterURL string `json:"poster_url,omitempty"`
}

func (e ContentEvent) JSON() []byte {
	b, _ := json.Marshal(e)
	return b
}

// Hub manages active SSE client channels. Safe for concurrent use.
type Hub struct {
	mu      sync.RWMutex
	clients map[string]chan ContentEvent
}

func NewHub() *Hub {
	return &Hub{clients: make(map[string]chan ContentEvent)}
}

// Subscribe registers a new SSE client.
// Returns a receive-only channel and an unsubscribe function that must be
// called when the client disconnects (typically via defer).
//
// Each channel is buffered (size 8) so a single slow client never blocks
// Broadcast — events are dropped for that client if the buffer fills.
func (h *Hub) Subscribe() (<-chan ContentEvent, func()) {
	id := uuid.New().String()
	ch := make(chan ContentEvent, 8)

	h.mu.Lock()
	h.clients[id] = ch
	h.mu.Unlock()

	unsub := func() {
		h.mu.Lock()
		delete(h.clients, id)
		h.mu.Unlock()
		// drain so any pending senders don't block
		for len(ch) > 0 {
			<-ch
		}
	}
	return ch, unsub
}

// Broadcast fans an event out to all connected clients.
// Non-blocking: clients whose buffer is full receive a dropped event, not a deadlock.
func (h *Hub) Broadcast(event ContentEvent) {
	h.mu.RLock()
	defer h.mu.RUnlock()
	for _, ch := range h.clients {
		select {
		case ch <- event:
		default:
			// client is too slow — drop rather than block
		}
	}
}

// Len returns the current number of connected SSE clients (useful for metrics).
func (h *Hub) Len() int {
	h.mu.RLock()
	defer h.mu.RUnlock()
	return len(h.clients)
}
