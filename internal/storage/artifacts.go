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
	dir := filepath.Dir(fullPath)
	if err := os.MkdirAll(dir, 0o700); err != nil {
		return "", "", fmt.Errorf("create artifact dir: %w", err)
	}
	// Re-verify resolved directory after creation to block symlink races.
	if _, err := s.safeJoin(relPath); err != nil {
		return "", "", err
	}
	tmp, err := os.CreateTemp(dir, ".artifact.*")
	if err != nil {
		return "", "", fmt.Errorf("create temp artifact %s: %w", relPath, err)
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
		return "", "", fmt.Errorf("chmod temp artifact %s: %w", relPath, err)
	}
	if _, err := tmp.Write(data); err != nil {
		_ = tmp.Close()
		return "", "", fmt.Errorf("write temp artifact %s: %w", relPath, err)
	}
	if err := tmp.Close(); err != nil {
		return "", "", fmt.Errorf("close temp artifact %s: %w", relPath, err)
	}
	if err := os.Rename(tmpPath, fullPath); err != nil {
		return "", "", fmt.Errorf("rename artifact %s: %w", relPath, err)
	}
	cleanupTmp = false

	sum := sha256.Sum256(data)
	return filepath.ToSlash(relPath), hex.EncodeToString(sum[:]), nil
}

// Read returns the contents of a previously saved artifact identified by relPath.
func (s *FileArtifactStore) Read(_ context.Context, relPath string) ([]byte, error) {
	fullPath, err := s.safeJoin(relPath)
	if err != nil {
		return nil, err
	}
	if info, lErr := os.Lstat(fullPath); lErr == nil && info.Mode()&os.ModeSymlink != 0 {
		return nil, fmt.Errorf("%w: artifact symlink rejected for %q", domain.ErrValidation, relPath)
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
	resolvedBase := cleanBase
	if rb, err := filepath.EvalSymlinks(cleanBase); err == nil {
		resolvedBase = rb
	}
	joined := filepath.Clean(filepath.Join(cleanBase, filepath.FromSlash(relPath)))
	prefix := cleanBase + string(os.PathSeparator)
	if !strings.HasPrefix(joined, prefix) {
		return "", fmt.Errorf("%w: path traversal rejected for %q", domain.ErrValidation, relPath)
	}
	// Walk deepest existing ancestor and reject any symlink resolving outside resolvedBase.
	probe := joined
	for {
		if info, lErr := os.Lstat(probe); lErr == nil {
			if info.Mode()&os.ModeSymlink != 0 {
				return "", fmt.Errorf("%w: symlink rejected for %q", domain.ErrValidation, relPath)
			}
			resolvedProbe, rErr := filepath.EvalSymlinks(probe)
			if rErr != nil {
				return "", fmt.Errorf("%w: resolve artifact path %q: %w", domain.ErrValidation, relPath, rErr)
			}
			resPrefix := resolvedBase + string(os.PathSeparator)
			if resolvedProbe != resolvedBase && !strings.HasPrefix(resolvedProbe, resPrefix) {
				return "", fmt.Errorf("%w: symlink escape rejected for %q", domain.ErrValidation, relPath)
			}
			break
		}
		parent := filepath.Dir(probe)
		if parent == probe || parent == "." || len(parent) < len(cleanBase) {
			break
		}
		probe = parent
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
