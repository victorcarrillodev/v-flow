package httpapi_test

import (
	"context"
	"net/http"
	"net/http/httptest"
	"path/filepath"
	"strings"
	"testing"
	"time"

	"github.com/coder/websocket"
	"github.com/coder/websocket/wsjson"

	"github.com/victorcarrillodev/v-flow/internal/domain"
	"github.com/victorcarrillodev/v-flow/internal/events"
	"github.com/victorcarrillodev/v-flow/internal/storage"
	httpapi "github.com/victorcarrillodev/v-flow/internal/transport/http"
)

func TestServer_AuthOriginAndWebSocketReplay(t *testing.T) {
	ctx := context.Background()
	tmp := t.TempDir()

	db, err := storage.Open(ctx, filepath.Join(tmp, "srv.db"))
	if err != nil {
		t.Fatalf("storage.Open: %v", err)
	}
	defer db.Close()

	token, err := httpapi.LoadOrCreateToken(filepath.Join(tmp, "auth.token"))
	if err != nil {
		t.Fatalf("LoadOrCreateToken: %v", err)
	}
	bus := events.NewBus(db, nil)

	srv, err := httpapi.NewServer(httpapi.Config{
		Addr:         "127.0.0.1:0",
		Version:      "0.1.0-test",
		Token:        token,
		DB:           db,
		Bus:          bus,
		PingInterval: 500 * time.Millisecond,
	})
	if err != nil {
		t.Fatalf("NewServer: %v", err)
	}
	ts := httptest.NewServer(srv.Handler())
	defer ts.Close()

	// Refuse non-loopback bind.
	if _, err := httpapi.NewServer(httpapi.Config{Addr: "0.0.0.0:47890", Token: token}); err == nil {
		t.Fatalf("expected non-loopback bind to be rejected")
	}

	// Health endpoint is public.
	resp, err := http.Get(ts.URL + "/api/v1/health")
	if err != nil {
		t.Fatalf("GET health: %v", err)
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("health status = %d, want 200", resp.StatusCode)
	}

	// Protected endpoint rejects missing token.
	resp, err = http.Get(ts.URL + "/api/v1/projects")
	if err != nil {
		t.Fatalf("GET projects no auth: %v", err)
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusUnauthorized {
		t.Fatalf("projects no auth = %d, want 401", resp.StatusCode)
	}

	// Rejects forbidden Origin.
	req, _ := http.NewRequest(http.MethodGet, ts.URL+"/api/v1/projects", nil)
	req.Header.Set("Origin", "https://evil.example.com")
	req.Header.Set("Authorization", "Bearer "+token)
	resp, err = http.DefaultClient.Do(req)
	if err != nil {
		t.Fatalf("GET evil origin: %v", err)
	}
	resp.Body.Close()
	if resp.StatusCode != http.StatusForbidden {
		t.Fatalf("evil origin = %d, want 403", resp.StatusCode)
	}

	// Seed events for replay.
	e1, err := bus.Publish(ctx, domain.Event{Actor: "system", Type: "one"})
	if err != nil {
		t.Fatalf("Publish e1: %v", err)
	}
	e2, err := bus.Publish(ctx, domain.Event{Actor: "system", Type: "two"})
	if err != nil {
		t.Fatalf("Publish e2: %v", err)
	}

	wsURL := "ws" + strings.TrimPrefix(ts.URL, "http") + "/api/v1/events/ws?after_seq=1&token=" + token
	wsCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	conn, wsResp, err := websocket.Dial(wsCtx, wsURL, nil)
	if wsResp != nil && wsResp.Body != nil {
		wsResp.Body.Close()
	}
	if err != nil {
		t.Fatalf("websocket.Dial: %v", err)
	}
	defer conn.Close(websocket.StatusNormalClosure, "")

	var replayed domain.Event
	if err := wsjson.Read(wsCtx, conn, &replayed); err != nil {
		t.Fatalf("wsjson.Read replay: %v", err)
	}
	if replayed.Seq != e2.Seq || e2.Seq <= e1.Seq {
		t.Fatalf("expected replayed seq %d, got %d", e2.Seq, replayed.Seq)
	}

	e3, err := bus.Publish(ctx, domain.Event{Actor: "system", Type: "three"})
	if err != nil {
		t.Fatalf("Publish e3: %v", err)
	}
	var live domain.Event
	if err := wsjson.Read(wsCtx, conn, &live); err != nil {
		t.Fatalf("wsjson.Read live: %v", err)
	}
	if live.Seq != e3.Seq {
		t.Fatalf("expected live seq %d, got %d", e3.Seq, live.Seq)
	}
}
