package watchparty

import (
	"crypto/rand"
	"encoding/hex"
	"sync"
	"time"
)

type EventKind string

const (
	EventPlay    EventKind = "play"
	EventPause   EventKind = "pause"
	EventSeek    EventKind = "seek"
	EventChat    EventKind = "chat"
	EventJoin    EventKind = "join"
	EventLeave   EventKind = "leave"
)

type Event struct {
	Kind      EventKind `json:"kind"`
	UserID    string    `json:"user_id"`
	Name      string    `json:"name,omitempty"`
	Position  float64   `json:"position,omitempty"`
	Message   string    `json:"message,omitempty"`
	Timestamp time.Time `json:"ts"`
}

type member struct {
	ch     chan Event
	userID string
	name   string
}

type Room struct {
	Code      string
	EpisodeID string
	HostID    string
	CreatedAt time.Time

	mu      sync.RWMutex
	members map[string]*member // keyed by userID
}

func newCode() string {
	b := make([]byte, 4)
	rand.Read(b)
	return hex.EncodeToString(b)
}

func NewRoom(episodeID, hostID string) *Room {
	return &Room{
		Code:      newCode(),
		EpisodeID: episodeID,
		HostID:    hostID,
		CreatedAt: time.Now(),
		members:   make(map[string]*member),
	}
}

func (r *Room) Join(userID, name string) chan Event {
	r.mu.Lock()
	defer r.mu.Unlock()
	ch := make(chan Event, 32)
	r.members[userID] = &member{ch: ch, userID: userID, name: name}
	return ch
}

func (r *Room) Leave(userID string) {
	r.mu.Lock()
	defer r.mu.Unlock()
	if m, ok := r.members[userID]; ok {
		close(m.ch)
		delete(r.members, userID)
	}
}

func (r *Room) Broadcast(e Event) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	for _, m := range r.members {
		select {
		case m.ch <- e:
		default:
		}
	}
}

func (r *Room) MemberCount() int {
	r.mu.RLock()
	defer r.mu.RUnlock()
	return len(r.members)
}

// Manager holds all active rooms.
type Manager struct {
	mu    sync.RWMutex
	rooms map[string]*Room
}

func NewManager() *Manager {
	m := &Manager{rooms: make(map[string]*Room)}
	go m.reap()
	return m
}

func (m *Manager) Create(episodeID, hostID string) *Room {
	room := NewRoom(episodeID, hostID)
	m.mu.Lock()
	m.rooms[room.Code] = room
	m.mu.Unlock()
	return room
}

func (m *Manager) Get(code string) (*Room, bool) {
	m.mu.RLock()
	defer m.mu.RUnlock()
	r, ok := m.rooms[code]
	return r, ok
}

func (m *Manager) Delete(code string) {
	m.mu.Lock()
	delete(m.rooms, code)
	m.mu.Unlock()
}

// reap removes empty rooms older than 4 hours.
func (m *Manager) reap() {
	for range time.Tick(10 * time.Minute) {
		cutoff := time.Now().Add(-4 * time.Hour)
		m.mu.Lock()
		for code, r := range m.rooms {
			if r.CreatedAt.Before(cutoff) && r.MemberCount() == 0 {
				delete(m.rooms, code)
			}
		}
		m.mu.Unlock()
	}
}
