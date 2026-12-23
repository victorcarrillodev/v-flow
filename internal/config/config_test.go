package config_test

import (
	"os"
	"path/filepath"
	"testing"

	"github.com/victorcarrillodev/v-flow/internal/config"
)

func TestResolvePaths_Overrides(t *testing.T) {
	tmp := t.TempDir()
	cfgDir := filepath.Join(tmp, "cfg")
	dataDir := filepath.Join(tmp, "data")

	t.Setenv("VFLOW_CONFIG_DIR", cfgDir)
	t.Setenv("VFLOW_DATA_DIR", dataDir)

	paths, err := config.ResolvePaths()
	if err != nil {
		t.Fatalf("ResolvePaths() unexpected error: %v", err)
	}
	if paths.ConfigDir != cfgDir {
		t.Fatalf("got ConfigDir %q, want %q", paths.ConfigDir, cfgDir)
	}
	if paths.DataDir != dataDir {
		t.Fatalf("got DataDir %q, want %q", paths.DataDir, dataDir)
	}
	if err := paths.EnsureDirs(); err != nil {
		t.Fatalf("EnsureDirs() unexpected error: %v", err)
	}

	for _, dir := range []string{paths.ConfigDir, paths.DataDir, paths.ArtifactsDir(), paths.WorktreesDir()} {
		info, statErr := os.Stat(dir)
		if statErr != nil {
			t.Fatalf("expected dir %s to exist: %v", dir, statErr)
		}
		if info.Mode().Perm() != 0o700 {
			t.Fatalf("dir %s perms = %o, want 700", dir, info.Mode().Perm())
		}
	}
}

func TestResolvePaths_XDG(t *testing.T) {
	tmp := t.TempDir()
	t.Setenv("VFLOW_CONFIG_DIR", "")
	t.Setenv("VFLOW_DATA_DIR", "")
	t.Setenv("XDG_CONFIG_HOME", filepath.Join(tmp, "xdg-cfg"))
	t.Setenv("XDG_DATA_HOME", filepath.Join(tmp, "xdg-data"))

	paths, err := config.ResolvePaths()
	if err != nil {
		t.Fatalf("ResolvePaths() unexpected error: %v", err)
	}
	wantCfg := filepath.Join(tmp, "xdg-cfg", "vflow")
	wantData := filepath.Join(tmp, "xdg-data", "vflow")
	if paths.ConfigDir != wantCfg {
		t.Fatalf("got ConfigDir %q, want %q", paths.ConfigDir, wantCfg)
	}
	if paths.DataDir != wantData {
		t.Fatalf("got DataDir %q, want %q", paths.DataDir, wantData)
	}
}

func TestLoadDaemonConfig_DefaultsAndYAML(t *testing.T) {
	tmp := t.TempDir()
	missing := filepath.Join(tmp, "missing.yaml")

	cfg, err := config.LoadDaemonConfig(missing)
	if err != nil {
		t.Fatalf("LoadDaemonConfig(missing) error: %v", err)
	}
	if cfg.Host != config.DefaultHost || cfg.Port != config.DefaultPort || cfg.MaxConcurrency != 2 {
		t.Fatalf("unexpected defaults: %+v", cfg)
	}

	custom := filepath.Join(tmp, "config.yaml")
	content := "port: 48000\nmax_concurrency: 4\nlog_level: debug\n"
	if err := os.WriteFile(custom, []byte(content), 0o600); err != nil {
		t.Fatalf("write config: %v", err)
	}

	cfg, err = config.LoadDaemonConfig(custom)
	if err != nil {
		t.Fatalf("LoadDaemonConfig(custom) error: %v", err)
	}
	if cfg.Port != 48000 || cfg.MaxConcurrency != 4 || cfg.LogLevel != "debug" {
		t.Fatalf("unexpected custom config: %+v", cfg)
	}
	if cfg.ListenAddr() != "127.0.0.1:48000" {
		t.Fatalf("got ListenAddr %q, want 127.0.0.1:48000", cfg.ListenAddr())
	}
}
