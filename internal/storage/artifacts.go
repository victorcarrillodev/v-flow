package storage

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/victorcarrillodev/v-flow/internal/domain"
)

// FileArtifactStore persists large logs, diffs, and reports on the local filesystem
// with SHA-256 digests and strict path-traversal guards.
type FileArtifactStore struct {
	baseDir string
}

// NewFileArtifactStore creates an ArtifactStore rooted at baseDir.
func NewFileArtifactStore(baseDir string) *FileArtifactStore {
	return &FileArtifactStore{baseDir: filepath.Clean(baseDir)}
}

// Save writes data under <baseDir>/<projectID>/<runID>/<name> and returns the
// relative path and SHA-256 hex digest.
func (s *FileArtifactStore) Save(_ context.Context, projectID, runID, name string, data []byte) (string, string, error) {
	if err := validateSegment(projectID, "project_id"); err != nil {
		return "", "", err
	}
	if err := validateSegment(runID, "run_id"); err != nil {
		return "", "", err
	}
	if err := validateSegment(name, "name"); err != nil {
		return "", "", err
	}

	relPath := filepath.Join(projectID, runID, name)
	fullPath, err := s.safeJoin(relPath)
	if err != nil {
		return "", "", err
	}
	if err := os.MkdirAll(filepath.Dir(fullPath), 0o700); err != nil {
		return "", "", fmt.Errorf("create artifact dir: %w", err)
	}
	if err := os.WriteFile(fullPath, data, 0o600); err != nil {
		return "", "", fmt.Errorf("write artifact %s: %w", relPath, err)
	}

	sum := sha256.Sum256(data)
	return filepath.ToSlash(relPath), hex.EncodeToString(sum[:]), nil
}

// Read returns the contents of a previously saved artifact identified by relPath.
func (s *FileArtifactStore) Read(_ context.Context, relPath string) ([]byte, error) {
	fullPath, err := s.safeJoin(relPath)
	if err != nil {
		return nil, err
	}
	data, err := os.ReadFile(fullPath) //nolint:gosec // Validated via safeJoin inside baseDir.
	if err != nil {
		return nil, fmt.Errorf("read artifact %s: %w", relPath, err)
	}
	return data, nil
}

func (s *FileArtifactStore) safeJoin(relPath string) (string, error) {
	if relPath == "" || filepath.IsAbs(relPath) || strings.Contains(relPath, "\x00") {
		return "", fmt.Errorf("%w: invalid artifact path %q", domain.ErrValidation, relPath)
	}
	cleanBase := filepath.Clean(s.baseDir)
	joined := filepath.Clean(filepath.Join(cleanBase, filepath.FromSlash(relPath)))
	prefix := cleanBase + string(os.PathSeparator)
	if !strings.HasPrefix(joined, prefix) {
		return "", fmt.Errorf("%w: path traversal rejected for %q", domain.ErrValidation, relPath)
	}
	return joined, nil
}

func validateSegment(seg, label string) error {
	if seg == "" || seg == "." || seg == ".." {
		return fmt.Errorf("%w: invalid %s %q", domain.ErrValidation, label, seg)
	}
	if strings.ContainsAny(seg, `/\`) || strings.Contains(seg, "..") || strings.Contains(seg, "\x00") {
		return fmt.Errorf("%w: unsafe %s %q", domain.ErrValidation, label, seg)
	}
	return nil
}
