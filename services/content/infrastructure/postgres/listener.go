package postgres

import (
	"context"
	"encoding/json"
	"log"
	"time"

	"github.com/jackc/pgx/v5"

	"github.com/lukemakhanu/juno_stream/services/content/infrastructure/sse"
)

// RunListener opens a dedicated PostgreSQL connection (separate from the pool)
// and listens on the "content_events" channel. Any payload received is decoded
// as a sse.ContentEvent and broadcast to the local SSE hub.
//
// Because every running instance calls RunListener with the same DB, a single
// pg_notify call reaches all instances simultaneously — the hub pattern scales
// horizontally without an external message broker.
//
// RunListener reconnects automatically on error. It returns only when ctx is
// cancelled (graceful shutdown).
func RunListener(ctx context.Context, dbURL string, hub *sse.Hub) {
	for {
		if ctx.Err() != nil {
			return
		}
		runListenerOnce(ctx, dbURL, hub)
		// wait before reconnect unless shutting down
		select {
		case <-time.After(5 * time.Second):
		case <-ctx.Done():
			return
		}
	}
}

func runListenerOnce(ctx context.Context, dbURL string, hub *sse.Hub) {
	conn, err := pgx.Connect(ctx, dbURL)
	if err != nil {
		log.Printf("content listener: connect: %v", err)
		return
	}
	defer conn.Close(ctx)

	if _, err := conn.Exec(ctx, "LISTEN content_events"); err != nil {
		log.Printf("content listener: LISTEN: %v", err)
		return
	}
	log.Printf("content listener: ready (SSE clients: %d)", hub.Len())

	for {
		notification, err := conn.WaitForNotification(ctx)
		if err != nil {
			if ctx.Err() != nil {
				return // clean shutdown
			}
			log.Printf("content listener: wait error: %v — reconnecting", err)
			return
		}

		var event sse.ContentEvent
		if err := json.Unmarshal([]byte(notification.Payload), &event); err != nil {
			log.Printf("content listener: bad payload: %v", err)
			continue
		}
		hub.Broadcast(event)
		log.Printf("content listener: broadcast %q to %d clients", event.Title, hub.Len())
	}
}
