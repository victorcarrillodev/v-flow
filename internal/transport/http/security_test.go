package httpapi_test

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/victorcarrillodev/v-flow/internal/events"
	"github.com/victorcarrillodev/v-flow/internal/storage"
	httpapi "github.com/victorcarrillodev/v-flow/internal/transport/http"
)

type apiHarness struct {
	t     *testing.T
	url   string
	token string
	db    *storage.DB
}

func newAPIHarness(t *testing.T) *apiHarness {
	t.Helper()
	ctx := context.Background()
	tmp := t.TempDir()
	db, err := storage.Open(ctx, filepath.Join(tmp, "api.db"))
	if err != nil {
		t.Fatalf("storage.Open: %v", err)
	}
	t.Cleanup(func() { _ = db.Close() })
	token, err := httpapi.LoadOrCreateToken(filepath.Join(tmp, "auth.token"))
	if err != nil {
		t.Fatalf("LoadOrCreateToken: %v", err)
	}
	srv, err := httpapi.NewServer(httpapi.Config{
		Addr: "127.0.0.1:0", Version: "test", Token: token, DB: db, Bus: events.NewBus(db, nil),
	})
	if err != nil {
		t.Fatalf("NewServer: %v", err)
	}
	ts := httptest.NewServer(srv.Handler())
	t.Cleanup(ts.Close)
	return &apiHarness{t: t, url: ts.URL, token: token, db: db}
}

// do sends a request. Headers map overrides defaults; an empty value removes the header.
func (h *apiHarness) do(method, path string, body any, headers map[string]string) (int, map[string]any, http.Header) {
	h.t.Helper()
	var rdr io.Reader
	if body != nil {
		b, err := json.Marshal(body)
		if err != nil {
			h.t.Fatalf("marshal: %v", err)
		}
		rdr = bytes.NewReader(b)
	}
	req, err := http.NewRequest(method, h.url+path, rdr)
	if err != nil {
		h.t.Fatalf("new request: %v", err)
	}
	req.Header.Set("Authorization", "Bearer "+h.token)
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	for k, v := range headers {
		if v == "" {
			req.Header.Del(k)
			continue
		}
		req.Header.Set(k, v)
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		h.t.Fatalf("%s %s: %v", method, path, err)
	}
	defer resp.Body.Close()
	raw, _ := io.ReadAll(resp.Body)
	var out map[string]any
	_ = json.Unmarshal(raw, &out)
	return resp.StatusCode, out, resp.Header
}

func TestIsAllowedOrigin(t *testing.T) {
	cases := map[string]bool{
		"":                          true, // CLI / TUI / curl
		"tauri://localhost":         true,
		"http://tauri.localhost":    true,
		"https://tauri.localhost":   true,
		"http://127.0.0.1:5173":     true,
		"http://localhost:47890":    true,
		"http://[::1]:5173":         true,
		"https://evil.example.com":  false,
		"http://localhost.evil.com": false,
		"http://127.0.0.1.nip.io":   false,
		"null":                      false,
		"file://localhost":          false,
		"ws://127.0.0.1:1":          false,
		"tauri://evil":              false,
		"http://%zz":                false,
	}
	for origin, want := range cases {
		if got := httpapi.IsAllowedOrigin(origin); got != want {
			t.Errorf("IsAllowedOrigin(%q) = %v, want %v", origin, got, want)
		}
	}
}

func TestValidateBearerToken(t *testing.T) {
	const tok = "0123456789abcdef0123456789abcdef"
	cases := []struct {
		header, expected string
		want             bool
	}{
		{"Bearer " + tok, tok, true},
		{"Bearer  " + tok + " ", tok, true},
		{"", tok, false},
		{"Bearer " + tok, "", false},
		{"bearer " + tok, tok, false},
		{"Basic " + tok, tok, false},
		{tok, tok, false},
		{"Bearer " + tok[:31], tok, false},
		{"Bearer " + tok + "x", tok, false},
		{"Bearer " + strings.Repeat("0", 32), tok, false},
	}
	for _, tc := range cases {
		if got := httpapi.ValidateBearerToken(tc.header, tc.expected); got != tc.want {
			t.Errorf("ValidateBearerToken(%q) = %v, want %v", tc.header, got, tc.want)
		}
	}
}

func TestLoadOrCreateToken_PermissionsReuseAndRegeneration(t *testing.T) {
	path := filepath.Join(t.TempDir(), "nested", "auth.token")
	tok, err := httpapi.LoadOrCreateToken(path)
	if err != nil {
		t.Fatalf("create: %v", err)
	}
	if len(tok) != 64 {
		t.Fatalf("expected 64 hex chars, got %d", len(tok))
	}
	info, err := os.Stat(path)
	if err != nil {
		t.Fatalf("stat: %v", err)
	}
	if perm := info.Mode().Perm(); perm != 0o600 {
		t.Fatalf("token file must be 0600, got %o", perm)
	}
	again, err := httpapi.LoadOrCreateToken(path)
	if err != nil || again != tok {
		t.Fatalf("expected existing token to be reused, got %q err=%v", again, err)
	}
	if err := os.WriteFile(path, []byte("short\n"), 0o600); err != nil {
		t.Fatalf("write: %v", err)
	}
	regen, err := httpapi.LoadOrCreateToken(path)
	if err != nil || regen == "short" || len(regen) != 64 {
		t.Fatalf("expected weak token to be regenerated, got %q err=%v", regen, err)
	}
}

func TestNewServer_RequiresToken(t *testing.T) {
	if _, err := httpapi.NewServer(httpapi.Config{Addr: "127.0.0.1:0"}); err == nil {
		t.Fatalf("expected empty token to be rejected")
	}
}

func TestSecurityMiddleware(t *testing.T) {
	h := newAPIHarness(t)
	const localOrigin = "http://127.0.0.1:5173"
	project := map[string]any{"name": "p", "repo_path": t.TempDir()}

	t.Run("wrong token is rejected", func(t *testing.T) {
		code, body, _ := h.do(http.MethodGet, "/api/v1/projects", nil, map[string]string{"Authorization": "Bearer nope"})
		if code != http.StatusUnauthorized || body["code"] != "unauthorized" {
			t.Fatalf("got %d %v", code, body)
		}
	})

	t.Run("browser mutation without CSRF header is rejected", func(t *testing.T) {
		code, body, _ := h.do(http.MethodPost, "/api/v1/projects", project, map[string]string{"Origin": localOrigin})
		if code != http.StatusForbidden || body["code"] != "csrf_required" {
			t.Fatalf("got %d %v", code, body)
		}
	})

	t.Run("browser mutation with CSRF header is accepted", func(t *testing.T) {
		code, body, hdr := h.do(http.MethodPost, "/api/v1/projects", project,
			map[string]string{"Origin": localOrigin, "X-VFlow-CSRF": "1"})
		if code != http.StatusCreated {
			t.Fatalf("got %d %v", code, body)
		}
		if hdr.Get("Access-Control-Allow-Origin") != localOrigin {
			t.Fatalf("expected CORS origin echo, got %q", hdr.Get("Access-Control-Allow-Origin"))
		}
	})

	t.Run("non-browser mutation does not need CSRF header", func(t *testing.T) {
		code, body, _ := h.do(http.MethodPost, "/api/v1/projects", map[string]any{"name": "cli", "repo_path": t.TempDir()}, nil)
		if code != http.StatusCreated {
			t.Fatalf("got %d %v", code, body)
		}
	})

	t.Run("preflight from allowed origin returns 204 without auth", func(t *testing.T) {
		code, _, hdr := h.do(http.MethodOptions, "/api/v1/projects", nil,
			map[string]string{"Origin": localOrigin, "Authorization": ""})
		if code != http.StatusNoContent || !strings.Contains(hdr.Get("Access-Control-Allow-Headers"), "X-VFlow-CSRF") {
			t.Fatalf("got %d headers=%v", code, hdr)
		}
	})

	t.Run("preflight from forbidden origin is rejected", func(t *testing.T) {
		code, _, _ := h.do(http.MethodOptions, "/api/v1/projects", nil,
			map[string]string{"Origin": "https://evil.example.com", "Authorization": ""})
		if code != http.StatusForbidden {
			t.Fatalf("got %d", code)
		}
	})

	t.Run("correlation id is echoed or generated", func(t *testing.T) {
		_, _, hdr := h.do(http.MethodGet, "/api/v1/health", nil, map[string]string{"X-Correlation-ID": "corr-xyz"})
		if hdr.Get("X-Correlation-ID") != "corr-xyz" || hdr.Get("X-Content-Type-Options") != "nosniff" {
			t.Fatalf("headers=%v", hdr)
		}
		_, _, hdr = h.do(http.MethodGet, "/api/v1/health", nil, nil)
		if hdr.Get("X-Correlation-ID") == "" {
			t.Fatalf("expected generated correlation id")
		}
	})

	t.Run("websocket without token is rejected", func(t *testing.T) {
		code, _, _ := h.do(http.MethodGet, "/api/v1/events/ws", nil, map[string]string{"Authorization": ""})
		if code != http.StatusUnauthorized {
			t.Fatalf("got %d", code)
		}
	})

	t.Run("websocket query token only applies to the ws route", func(t *testing.T) {
		code, _, _ := h.do(http.MethodGet, "/api/v1/projects?token="+h.token, nil, map[string]string{"Authorization": ""})
		if code != http.StatusUnauthorized {
			t.Fatalf("query token must not authenticate REST routes, got %d", code)
		}
	})

	t.Run("empty listen addr is rejected", func(t *testing.T) {
		if _, err := httpapi.NewServer(httpapi.Config{Addr: "", Token: h.token}); err == nil {
			t.Fatalf("expected empty Addr to be rejected")
		}
	})

	t.Run("invalid ws after_seq returns 400", func(t *testing.T) {
		code, body, _ := h.do(http.MethodGet, "/api/v1/events/ws?after_seq=abc", nil, nil)
		if code != http.StatusBadRequest || body["code"] != "invalid_after_seq" {
			t.Fatalf("expected 400 invalid_after_seq, got %d %v", code, body)
		}
	})

	t.Run("oversized body is rejected by MaxBytesReader", func(t *testing.T) {
		bigName := strings.Repeat("x", (4<<20)+1024)
		code, _, _ := h.do(http.MethodPost, "/api/v1/projects", map[string]any{
			"name":      bigName,
			"repo_path": t.TempDir(),
		}, nil)
		if code != http.StatusBadRequest && code != http.StatusRequestEntityTooLarge {
			t.Fatalf("expected 400/413 for oversized body, got %d", code)
		}
	})
}
