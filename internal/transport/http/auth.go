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
	if info, statErr := os.Stat(cleanPath); statErr == nil {
		if info.Mode().Perm()&0o077 != 0 {
			_ = os.Chmod(cleanPath, 0o600)
		}
	}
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

	dir := filepath.Dir(cleanPath)
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return "", fmt.Errorf("create auth token dir: %w", err)
	}
	tmp, err := os.CreateTemp(dir, ".auth.token.*")
	if err != nil {
		return "", fmt.Errorf("create temp auth token %s: %w", cleanPath, err)
	}
	tmpPath := tmp.Name()
	cleanupTmp := true
	defer func() {
		if cleanupTmp {
			_ = os.Remove(tmpPath)
		}
	}()
	if err := tmp.Chmod(0o600); err != nil {
		_ = tmp.Close()
		return "", fmt.Errorf("chmod temp auth token: %w", err)
	}
	if _, err := tmp.WriteString(token + "\n"); err != nil {
		_ = tmp.Close()
		return "", fmt.Errorf("write temp auth token: %w", err)
	}
	if err := tmp.Close(); err != nil {
		return "", fmt.Errorf("close temp auth token: %w", err)
	}
	if err := os.Rename(tmpPath, cleanPath); err != nil {
		return "", fmt.Errorf("rename auth token %s: %w", cleanPath, err)
	}
	cleanupTmp = false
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
