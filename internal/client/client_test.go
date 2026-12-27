package client

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/coder/websocket"
	"github.com/coder/websocket/wsjson"

	"github.com/victorcarrillodev/v-flow/internal/domain"
)

func TestNewFromEnvAndEventsURL(t *testing.T) {
	c, err := NewFromEnv("127.0.0.1:47890/", "tok-123")
	if err != nil {
		t.Fatalf("NewFromEnv: %v", err)
	}
	if c.BaseURL != "http://127.0.0.1:47890" {
		t.Fatalf("unexpected BaseURL: %s", c.BaseURL)
	}
	u := c.EventsURL(42)
	if !strings.HasPrefix(u, "ws://127.0.0.1:47890/api/v1/events/ws?") {
		t.Fatalf("unexpected EventsURL: %s", u)
	}
	if !strings.Contains(u, "after_seq=42") || !strings.Contains(u, "token=tok-123") {
		t.Fatalf("missing query params in EventsURL: %s", u)
	}
}

func TestDoJSON(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer secret-tok" {
			http.Error(w, "missing auth", http.StatusUnauthorized)
			return
		}
		if r.URL.Path == "/ok" {
			w.Header().Set("Content-Type", "application/json")
			_ = json.NewEncoder(w).Encode(map[string]string{"status": "ok"})
			return
		}
		if r.URL.Path == "/bad-json" {
			_, _ = w.Write([]byte("not-json"))
			return
		}
		http.Error(w, "not found", http.StatusNotFound)
	}))
	defer srv.Close()

	c := &Client{BaseURL: srv.URL, Token: "secret-tok", HTTP: srv.Client()}

	var out map[string]string
	if err := c.DoJSON(context.Background(), http.MethodGet, "/ok", nil, &out); err != nil {
		t.Fatalf("DoJSON /ok: %v", err)
	}
	if out["status"] != "ok" {
		t.Fatalf("unexpected response: %+v", out)
	}

	if err := c.DoJSON(context.Background(), http.MethodGet, "/missing", nil, &out); err == nil || !strings.Contains(err.Error(), "404") {
		t.Fatalf("expected 404 error, got: %v", err)
	}

	if err := c.DoJSON(context.Background(), http.MethodGet, "/bad-json", nil, &out); err == nil || !strings.Contains(err.Error(), "decode") {
		t.Fatalf("expected decode error, got: %v", err)
	}
}

func TestStreamEvents(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		conn, err := websocket.Accept(w, r, &websocket.AcceptOptions{InsecureSkipVerify: true})
		if err != nil {
			return
		}
		defer func() { _ = conn.Close(websocket.StatusNormalClosure, "") }()
		_ = wsjson.Write(r.Context(), conn, domain.Event{Seq: 7, Type: "task.started", Actor: "test"})
		<-r.Context().Done()
	}))
	defer srv.Close()

	c := &Client{BaseURL: srv.URL, Token: "t"}
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()

	ch := make(chan domain.Event, 4)
	errCh := make(chan error, 1)
	go func() {
		errCh <- c.StreamEvents(ctx, 0, ch)
	}()

	evt := <-ch
	if evt.Seq != 7 || evt.Type != "task.started" {
		t.Fatalf("unexpected event: %+v", evt)
	}
	cancel()
	<-errCh
}
