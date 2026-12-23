package config

import (
	"errors"
	"fmt"
	"net"
	"os"
	"path/filepath"
	"strconv"

	"gopkg.in/yaml.v3"
)

const (
	DefaultHost           = "127.0.0.1"
	DefaultPort           = 47890
	DefaultMaxConcurrency = 2
	DefaultLogLevel       = "info"
)

// DaemonConfig holds local daemon runtime settings loaded from XDG config.
type DaemonConfig struct {
	Host           string `yaml:"host"`
	Port           int    `yaml:"port"`
	MaxConcurrency int    `yaml:"max_concurrency"`
	LogLevel       string `yaml:"log_level"`
	LogFormat      string `yaml:"log_format"`
}

// DefaultDaemonConfig returns secure local-first defaults.
func DefaultDaemonConfig() DaemonConfig {
	return DaemonConfig{
		Host:           DefaultHost,
		Port:           DefaultPort,
		MaxConcurrency: DefaultMaxConcurrency,
		LogLevel:       DefaultLogLevel,
		LogFormat:      "json",
	}
}

// LoadDaemonConfig reads YAML config from path if present, overlaying defaults.
// If the file does not exist, defaults are returned with no error.
func LoadDaemonConfig(path string) (DaemonConfig, error) {
	cfg := DefaultDaemonConfig()

	cleanPath := filepath.Clean(path)
	data, err := os.ReadFile(cleanPath) //nolint:gosec // Config path is resolved from trusted XDG/CLI config.
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return cfg, nil
		}
		return cfg, fmt.Errorf("read daemon config %s: %w", path, err)
	}

	if err := yaml.Unmarshal(data, &cfg); err != nil {
		return cfg, fmt.Errorf("parse daemon config %s: %w", path, err)
	}

	if cfg.Host == "" {
		cfg.Host = DefaultHost
	}
	if cfg.Port <= 0 || cfg.Port > 65535 {
		return cfg, fmt.Errorf("invalid port %d: must be between 1 and 65535", cfg.Port)
	}
	if cfg.MaxConcurrency < 1 {
		cfg.MaxConcurrency = DefaultMaxConcurrency
	}
	if cfg.LogLevel == "" {
		cfg.LogLevel = DefaultLogLevel
	}
	if cfg.LogFormat == "" {
		cfg.LogFormat = "json"
	}

	return cfg, nil
}

// ListenAddr returns the formatted host:port bind address (IPv6-safe).
func (c DaemonConfig) ListenAddr() string {
	return net.JoinHostPort(c.Host, strconv.Itoa(c.Port))
}
