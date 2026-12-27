package config

import (
	"fmt"
	"os"
	"path/filepath"
)

const appDirName = "vflow"

// Paths holds resolved XDG-compliant directories for V-Flow configuration and data.
type Paths struct {
	ConfigDir string
	DataDir   string
}

// ResolvePaths computes V-Flow's configuration and data directories.
// Environment overrides VFLOW_CONFIG_DIR and VFLOW_DATA_DIR take precedence
// over XDG_CONFIG_HOME / XDG_DATA_HOME (useful for isolated tests and scripts).
func ResolvePaths() (Paths, error) {
	var home string
	resolveHome := func() (string, error) {
		if home != "" {
			return home, nil
		}
		h, err := os.UserHomeDir()
		if err != nil {
			return "", fmt.Errorf("resolve user home dir: %w", err)
		}
		home = h
		return home, nil
	}

	configDir := os.Getenv("VFLOW_CONFIG_DIR")
	if configDir == "" {
		xdgConfig := os.Getenv("XDG_CONFIG_HOME")
		if xdgConfig == "" {
			h, err := resolveHome()
			if err != nil {
				return Paths{}, err
			}
			xdgConfig = filepath.Join(h, ".config")
		}
		configDir = filepath.Join(xdgConfig, appDirName)
	}

	dataDir := os.Getenv("VFLOW_DATA_DIR")
	if dataDir == "" {
		xdgData := os.Getenv("XDG_DATA_HOME")
		if xdgData == "" {
			h, err := resolveHome()
			if err != nil {
				return Paths{}, err
			}
			xdgData = filepath.Join(h, ".local", "share")
		}
		dataDir = filepath.Join(xdgData, appDirName)
	}

	return Paths{
		ConfigDir: filepath.Clean(configDir),
		DataDir:   filepath.Clean(dataDir),
	}, nil
}

// ConfigFilePath returns the path to the global daemon YAML config file.
func (p Paths) ConfigFilePath() string {
	return filepath.Join(p.ConfigDir, "config.yaml")
}

// AuthTokenPath returns the path to the local bearer token file (0600).
func (p Paths) AuthTokenPath() string {
	return filepath.Join(p.ConfigDir, "auth.token")
}

// DBPath returns the path to the primary SQLite database file.
func (p Paths) DBPath() string {
	return filepath.Join(p.DataDir, "vflow.db")
}

// ArtifactsDir returns the directory storing run logs, diffs, and reports.
func (p Paths) ArtifactsDir() string {
	return filepath.Join(p.DataDir, "artifacts")
}

// WorktreesDir returns the directory storing isolated Git worktrees per run.
func (p Paths) WorktreesDir() string {
	return filepath.Join(p.DataDir, "worktrees")
}

// EnsureDirs creates all required V-Flow directories with owner-only permissions (0700).
func (p Paths) EnsureDirs() error {
	dirs := []string{
		p.ConfigDir,
		p.DataDir,
		p.ArtifactsDir(),
		p.WorktreesDir(),
	}
	for _, dir := range dirs {
		if err := os.MkdirAll(dir, 0o700); err != nil {
			return fmt.Errorf("create dir %s: %w", dir, err)
		}
	}
	return nil
}
