package workspace

import (
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"

	"github.com/victorcarrillodev/v-flow/internal/domain"
)

const maxProjectConfigBytes = 1 << 20 // 1 MiB

// ResolveProjectConfigPath resolves <repoPath>/.vflow/config.yaml while rejecting
// any symlink on .vflow or config.yaml or any target escaping the resolved repository root.
func ResolveProjectConfigPath(repoPath string) (resolvedRepo, cfgDir, cfgPath string, err error) {
	cleanRepo := filepath.Clean(repoPath)
	resolvedRepo, err = filepath.EvalSymlinks(cleanRepo)
	if err != nil {
		return "", "", "", fmt.Errorf("resolve repository path: %w", err)
	}
	cfgDir = filepath.Join(resolvedRepo, ".vflow")
	if info, lErr := os.Lstat(cfgDir); lErr == nil {
		if info.Mode()&os.ModeSymlink != 0 {
			return "", "", "", fmt.Errorf("%w: .vflow symlink is not allowed", domain.ErrValidation)
		}
		if !info.IsDir() {
			return "", "", "", fmt.Errorf("%w: .vflow must be a directory", domain.ErrValidation)
		}
	} else if !errors.Is(lErr, os.ErrNotExist) {
		return "", "", "", fmt.Errorf("stat .vflow: %w", lErr)
	}

	cfgPath = filepath.Join(cfgDir, "config.yaml")
	if info, lErr := os.Lstat(cfgPath); lErr == nil {
		if info.Mode()&os.ModeSymlink != 0 {
			return "", "", "", fmt.Errorf("%w: config.yaml symlink is not allowed", domain.ErrValidation)
		}
		if !info.Mode().IsRegular() {
			return "", "", "", fmt.Errorf("%w: config.yaml must be a regular file", domain.ErrValidation)
		}
	} else if !errors.Is(lErr, os.ErrNotExist) {
		return "", "", "", fmt.Errorf("stat config.yaml: %w", lErr)
	}

	return resolvedRepo, cfgDir, cfgPath, nil
}

// ReadProjectConfig safely reads a project's .vflow/config.yaml (up to 1 MiB)
// without following symlinks outside the repository root.
func ReadProjectConfig(repoPath string) (string, bool, error) {
	_, _, cfgPath, err := ResolveProjectConfigPath(repoPath)
	if err != nil {
		return "", false, err
	}
	f, err := os.Open(cfgPath) //nolint:gosec // Non-symlink path strictly inside resolvedRepo.
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return "", false, nil
		}
		return "", false, err
	}
	defer func() { _ = f.Close() }()
	data, err := io.ReadAll(io.LimitReader(f, maxProjectConfigBytes+1))
	if err != nil {
		return "", false, err
	}
	if len(data) > maxProjectConfigBytes {
		return "", false, fmt.Errorf("%w: .vflow/config.yaml exceeds 1 MiB limit", domain.ErrValidation)
	}
	text := string(data)
	if strings.TrimSpace(text) == "" {
		return "", false, nil
	}
	return text, true, nil
}
