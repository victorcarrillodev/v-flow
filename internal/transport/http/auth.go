package httpapi

import (
	"crypto/rand"
	"crypto/subtle"
	"encoding/hex"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
)

// LoadOrCreateToken loads the local daemon bearer token from path or generates
// a new cryptographically random token with owner-only permissions (0600).
func LoadOrCreateToken(path string) (string, error) {
	cleanPath := filepath.Clean(path)
	data, err := os.ReadFile(cleanPath) //nolint:gosec // Token path comes from trusted XDG config.
	if err == nil {
		token := strings.TrimSpace(string(data))
		if len(token) >= 32 {
			return token, nil
		}
	} else if !errors.Is(err, os.ErrNotExist) {
		return "", fmt.Errorf("read auth token %s: %w", cleanPath, err)
	}

	buf := make([]byte, 32)
	if _, err := rand.Read(buf); err != nil {
		return "", fmt.Errorf("generate auth token: %w", err)
	}
	token := hex.EncodeToString(buf)

	if err := os.MkdirAll(filepath.Dir(cleanPath), 0o700); err != nil {
		return "", fmt.Errorf("create auth token dir: %w", err)
	}
	if err := os.WriteFile(cleanPath, []byte(token+"\n"), 0o600); err != nil {
		return "", fmt.Errorf("write auth token %s: %w", cleanPath, err)
	}
	return token, nil
}

// ValidateBearerToken performs a constant-time comparison against expectedToken.
func ValidateBearerToken(authHeader, expectedToken string) bool {
	if expectedToken == "" || authHeader == "" {
		return false
	}
	const prefix = "Bearer "
	if !strings.HasPrefix(authHeader, prefix) {
		return false
	}
	provided := strings.TrimSpace(strings.TrimPrefix(authHeader, prefix))
	if len(provided) != len(expectedToken) {
		return false
	}
	return subtle.ConstantTimeCompare([]byte(provided), []byte(expectedToken)) == 1
}
