package httpapi

import (
	"context"
	"net/http"
	"strconv"
	"time"

	"github.com/coder/websocket"
	"github.com/coder/websocket/wsjson"
)

func (s *Server) handleEventsWS(w http.ResponseWriter, r *http.Request) {
	afterSeq := int64(0)
	if raw := r.URL.Query().Get("after_seq"); raw != "" {
		if parsed, err := strconv.ParseInt(raw, 10, 64); err == nil && parsed >= 0 {
			afterSeq = parsed
		}
	}

	conn, err := websocket.Accept(w, r, &websocket.AcceptOptions{
		OriginPatterns: []string{
			"127.0.0.1", "127.0.0.1:*",
			"localhost", "localhost:*",
			"[::1]", "[::1]:*",
			"tauri://localhost", "http://tauri.localhost", "https://tauri.localhost",
		},
	})
	if err != nil {
		return
	}
	defer func() {
		_ = conn.Close(websocket.StatusNormalClosure, "closing")
	}()

	ctx := conn.CloseRead(r.Context())

	sub := s.bus.Subscribe(128)
	defer sub.Close()

	lastSeq := afterSeq
	if afterSeq == 0 && r.URL.Query().Has("after_seq") && s.db != nil {
		if recent, err := s.db.ListRecentEvents(ctx, 250); err == nil {
			for _, evt := range recent {
				if evt.Seq <= lastSeq {
					continue
				}
				if err := writeWSEvent(ctx, conn, evt); err != nil {
					return
				}
				lastSeq = evt.Seq
			}
		}
	} else if afterSeq > 0 {
		const pageSize = 500
		for {
			replayed, err := s.bus.ReplayAfter(ctx, lastSeq, pageSize)
			if err != nil || len(replayed) == 0 {
				break
			}
			for _, evt := range replayed {
				if evt.Seq <= lastSeq {
					continue
				}
				if err := writeWSEvent(ctx, conn, evt); err != nil {
					return
				}
				lastSeq = evt.Seq
			}
			if len(replayed) < pageSize {
				break
			}
		}
	}

	pingInterval := s.pingInterval
	if pingInterval <= 0 {
		pingInterval = 20 * time.Second
	}
	ticker := time.NewTicker(pingInterval)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case evt, ok := <-sub.Events():
			if !ok {
				return
			}
			if evt.Seq <= lastSeq {
				continue
			}
			if err := writeWSEvent(ctx, conn, evt); err != nil {
				return
			}
			lastSeq = evt.Seq
		case <-ticker.C:
			pingCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
			err := conn.Ping(pingCtx)
			cancel()
			if err != nil {
				return
			}
		}
	}
}

func writeWSEvent(ctx context.Context, conn *websocket.Conn, evt any) error {
	writeCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	return wsjson.Write(writeCtx, conn, evt)
}
