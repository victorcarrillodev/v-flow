package httpapi

import (
	"context"
	"net/http"
	"strconv"
	"time"

	"github.com/coder/websocket"
	"github.com/coder/websocket/wsjson"
	"github.com/victorcarrillodev/v-flow/internal/logging"
)

func (s *Server) handleEventsWS(w http.ResponseWriter, r *http.Request) {
	corrID := logging.CorrelationIDFromContext(r.Context())
	if s.bus == nil {
		writeJSONError(w, http.StatusServiceUnavailable, "bus_unavailable", "event bus is unavailable", corrID)
		return
	}
	afterSeq := int64(0)
	if raw := r.URL.Query().Get("after_seq"); raw != "" {
		parsed, err := strconv.ParseInt(raw, 10, 64)
		if err != nil || parsed < 0 {
			writeJSONError(w, http.StatusBadRequest, "invalid_after_seq", "after_seq must be a non-negative integer", corrID)
			return
		}
		afterSeq = parsed
	}

	// Origin validation is enforced strictly by securityMiddleware (IsAllowedOrigin)
	// before this handler runs, avoiding path.Match's "[::1]" character-class quirk.
	conn, err := websocket.Accept(w, r, &websocket.AcceptOptions{
		InsecureSkipVerify: true,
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
	var ok bool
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
		lastSeq, ok = s.replayEvents(ctx, conn, lastSeq)
		if !ok {
			return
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
			if lastSeq > 0 && evt.Seq > lastSeq+1 {
				var replayedOK bool
				lastSeq, replayedOK = s.replayEvents(ctx, conn, lastSeq)
				if !replayedOK {
					return
				}
				if evt.Seq <= lastSeq {
					continue
				}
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

func (s *Server) replayEvents(ctx context.Context, conn *websocket.Conn, lastSeq int64) (int64, bool) {
	const pageSize = 500
	for {
		replayed, err := s.bus.ReplayAfter(ctx, lastSeq, pageSize)
		if err != nil {
			return lastSeq, false
		}
		if len(replayed) == 0 {
			return lastSeq, true
		}
		for _, evt := range replayed {
			if evt.Seq <= lastSeq {
				continue
			}
			if err := writeWSEvent(ctx, conn, evt); err != nil {
				return lastSeq, false
			}
			lastSeq = evt.Seq
		}
		if len(replayed) < pageSize {
			return lastSeq, true
		}
	}
}

func writeWSEvent(ctx context.Context, conn *websocket.Conn, evt any) error {
	writeCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	return wsjson.Write(writeCtx, conn, evt)
}
