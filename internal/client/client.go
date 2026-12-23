package client

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/coder/websocket"
	"github.com/coder/websocket/wsjson"

	"github.com/victorcarrillodev/v-flow/internal/config"
	"github.com/victorcarrillodev/v-flow/internal/domain"
)

// Client is a pure HTTP/WebSocket client for the local V-Flow daemon.
// Constitution P2: zero business logic, zero direct SQLite access.
type Client struct {
	BaseURL string
	Token   string
	HTTP    *http.Client
}

// NewFromEnv builds a Client resolving address/token from overrides or XDG config.
func NewFromEnv(addr, token string) (*Client, error) {
	paths, err := config.ResolvePaths()
	if err != nil {
		return nil, err
	}
	if addr == "" {
		cfg, cfgErr := config.LoadDaemonConfig(paths.ConfigFilePath())
		if cfgErr == nil {
			addr = cfg.ListenAddr()
		} else {
			addr = fmt.Sprintf("%s:%d", config.DefaultHost, config.DefaultPort)
		}
	}
	baseURL := addr
	if !strings.HasPrefix(baseURL, "http://") && !strings.HasPrefix(baseURL, "https://") {
		baseURL = "http://" + baseURL
	}
	baseURL = strings.TrimRight(baseURL, "/")

	if token == "" {
		if raw, err := os.ReadFile(filepath.Clean(paths.AuthTokenPath())); err == nil { //nolint:gosec // Trusted XDG token path.
			token = strings.TrimSpace(string(raw))
		}
	}
	return &Client{
		BaseURL: baseURL,
		Token:   token,
		HTTP:    &http.Client{Timeout: 30 * time.Second},
	}, nil
}

// DoJSON sends an authenticated JSON request to the daemon and decodes the response into out.
func (c *Client) DoJSON(ctx context.Context, method, path string, body, out any) error {
	var reader io.Reader
	if body != nil {
		buf, err := json.Marshal(body)
		if err != nil {
			return fmt.Errorf("marshal request: %w", err)
		}
		reader = bytes.NewReader(buf)
	}

	req, err := http.NewRequestWithContext(ctx, method, c.BaseURL+path, reader)
	if err != nil {
		return fmt.Errorf("build request: %w", err)
	}
	req.Header.Set("Accept", "application/json")
	if c.Token != "" {
		req.Header.Set("Authorization", "Bearer "+c.Token)
	}
	if body != nil {
		req.Header.Set("Content-Type", "application/json")
	}

	httpClient := c.HTTP
	if httpClient == nil {
		httpClient = http.DefaultClient
	}
	resp, err := httpClient.Do(req)
	if err != nil {
		return fmt.Errorf("daemon request %s %s: %w", method, path, err)
	}
	defer func() { _ = resp.Body.Close() }()

	respBytes, err := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
	if err != nil {
		return fmt.Errorf("read response: %w", err)
	}
	if resp.StatusCode >= 400 {
		return fmt.Errorf("daemon %s %s returned %d: %s", method, path, resp.StatusCode, strings.TrimSpace(string(respBytes)))
	}
	if out != nil && len(respBytes) > 0 {
		if err := json.Unmarshal(respBytes, out); err != nil {
			return fmt.Errorf("decode response: %w", err)
		}
	}
	return nil
}

// EventsURL returns the ws:// URL for /api/v1/events/ws with after_seq and bearer token.
func (c *Client) EventsURL(afterSeq int64) string {
	wsBase := strings.Replace(c.BaseURL, "https://", "wss://", 1)
	wsBase = strings.Replace(wsBase, "http://", "ws://", 1)
	q := url.Values{}
	if afterSeq > 0 {
		q.Set("after_seq", fmt.Sprintf("%d", afterSeq))
	}
	if c.Token != "" {
		q.Set("token", c.Token)
	}
	return wsBase + "/api/v1/events/ws?" + q.Encode()
}

// StreamEvents connects to the daemon WebSocket and forwards events to ch until ctx cancels.
func (c *Client) StreamEvents(ctx context.Context, afterSeq int64, ch chan<- domain.Event) error {
	conn, resp, err := websocket.Dial(ctx, c.EventsURL(afterSeq), nil)
	if resp != nil && resp.Body != nil {
		_ = resp.Body.Close()
	}
	if err != nil {
		return err
	}
	defer func() { _ = conn.Close(websocket.StatusNormalClosure, "") }()

	for {
		var evt domain.Event
		if err := wsjson.Read(ctx, conn, &evt); err != nil {
			return err
		}
		select {
		case ch <- evt:
		case <-ctx.Done():
			return ctx.Err()
		}
	}
}
