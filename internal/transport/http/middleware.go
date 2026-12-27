package httpapi

import (
	"encoding/json"
	"net/http"
	"net/url"
	"strings"

	"github.com/google/uuid"

	"github.com/victorcarrillodev/v-flow/internal/logging"
)

// IsAllowedOrigin restricts browser origins to Tauri Desktop and loopback HTTP origins.
// Empty Origin is allowed for non-browser clients (CLI, TUI, curl).
func IsAllowedOrigin(origin string) bool {
	if origin == "" {
		return true
	}
	switch origin {
	case "tauri://localhost", "http://tauri.localhost", "https://tauri.localhost":
		return true
	}
	u, err := url.Parse(origin)
	if err != nil {
		return false
	}
	if u.Scheme != "http" && u.Scheme != "https" {
		return false
	}
	host := strings.ToLower(u.Hostname())
	return host == "127.0.0.1" || host == "localhost" || host == "::1"
}

func (s *Server) securityMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		corrID := r.Header.Get("X-Correlation-ID")
		if corrID == "" {
			corrID = uuid.NewString()
		}
		w.Header().Set("X-Correlation-ID", corrID)
		w.Header().Set("X-Content-Type-Options", "nosniff")
		ctx := logging.WithCorrelationID(r.Context(), corrID)
		r = r.WithContext(ctx)

		origin := r.Header.Get("Origin")
		if !IsAllowedOrigin(origin) {
			writeJSONError(w, http.StatusForbidden, "forbidden_origin", "origin is not allowed", corrID)
			return
		}
		if origin != "" {
			w.Header().Set("Access-Control-Allow-Origin", origin)
			w.Header().Set("Vary", "Origin")
			w.Header().Set("Access-Control-Allow-Headers", "Authorization, Content-Type, X-Correlation-ID, X-VFlow-CSRF")
			w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
		}
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}

		// Public health check endpoint requires no bearer token.
		if r.URL.Path == "/api/v1/health" {
			next.ServeHTTP(w, r)
			return
		}

		// Auth check for REST & WebSocket routes.
		authHeader := r.Header.Get("Authorization")
		if authHeader == "" && r.URL.Path == "/api/v1/events/ws" {
			if qt := r.URL.Query().Get("token"); qt != "" {
				authHeader = "Bearer " + qt
			}
		}
		if !ValidateBearerToken(authHeader, s.token) {
			writeJSONError(w, http.StatusUnauthorized, "unauthorized", "invalid or missing bearer token", corrID)
			return
		}

		// CSRF defense for browser-origin mutating requests (NFR-02).
		if origin != "" && r.Method != http.MethodGet && r.Method != http.MethodHead && r.Method != http.MethodOptions {
			if r.Header.Get("X-VFlow-CSRF") == "" {
				writeJSONError(w, http.StatusForbidden, "csrf_required", "missing X-VFlow-CSRF header", corrID)
				return
			}
		}

		// Bound HTTP request body size (4 MiB) for non-WebSocket routes.
		if r.Body != nil && r.URL.Path != "/api/v1/events/ws" {
			r.Body = http.MaxBytesReader(w, r.Body, 4<<20)
		}

		next.ServeHTTP(w, r)
	})
}

func writeJSONError(w http.ResponseWriter, status int, code, message, corrID string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(map[string]string{
		"code":           code,
		"message":        message,
		"correlation_id": corrID,
	})
}
