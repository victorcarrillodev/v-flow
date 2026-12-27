package verification

import (
	"errors"
	"fmt"
	"io"
	"os"
	"path/filepath"

	"gopkg.in/yaml.v3"

	"github.com/victorcarrillodev/v-flow/internal/domain"
)

// CheckSpec describes a verification command declared in .vflow/config.yaml.
type CheckSpec struct {
	Level    string `yaml:"level"`
	Name     string `yaml:"name"`
	Command  string `yaml:"command"`
	Required bool   `yaml:"required"`
}

// ProjectConfigDraft matches packages/contracts/schemas/project-config.v1.schema.json.
type ProjectConfigDraft struct {
	SchemaVersion  string   `yaml:"schema_version"`
	Stack          []string `yaml:"stack"`
	MaxConcurrency int      `yaml:"max_concurrency"`
	Verification   struct {
		Commands []CheckSpec `yaml:"commands"`
	} `yaml:"verification"`
}

// DetectStack inspects repoPath markers and returns detected technology stack tags.
func DetectStack(repoPath string) []string {
	clean := filepath.Clean(repoPath)
	markers := []struct{ file, stack string }{
		{"go.mod", "go"},
		{"package.json", "node"},
		{"bun.lock", "bun"},
		{"Cargo.toml", "rust"},
		{"pyproject.toml", "python"},
		{"Makefile", "make"},
	}
	var stack []string
	for _, m := range markers {
		if _, err := os.Stat(filepath.Join(clean, m.file)); err == nil {
			stack = append(stack, m.stack)
		}
	}
	if len(stack) == 0 {
		stack = []string{"generic"}
	}
	return stack
}

// LoadProjectChecks reads verification commands declared in <repoOrWorktree>/.vflow/config.yaml
// without following symlinks and enforcing a 1 MiB cap. Returns nil, nil when no config file exists.
func LoadProjectChecks(repoOrWorktreePath string) ([]CheckSpec, error) {
	if repoOrWorktreePath == "" {
		return nil, nil
	}
	cleanRepo := filepath.Clean(repoOrWorktreePath)
	resolvedRepo, err := filepath.EvalSymlinks(cleanRepo)
	if err != nil {
		return nil, fmt.Errorf("resolve repo path: %w", err)
	}
	cfgDir := filepath.Join(resolvedRepo, ".vflow")
	if info, lErr := os.Lstat(cfgDir); lErr == nil && info.Mode()&os.ModeSymlink != 0 {
		return nil, fmt.Errorf("%w: .vflow symlink is not allowed", domain.ErrValidation)
	}
	cfgPath := filepath.Join(cfgDir, "config.yaml")
	if info, lErr := os.Lstat(cfgPath); lErr == nil {
		if info.Mode()&os.ModeSymlink != 0 {
			return nil, fmt.Errorf("%w: config.yaml symlink is not allowed", domain.ErrValidation)
		}
		if !info.Mode().IsRegular() {
			return nil, fmt.Errorf("%w: config.yaml must be a regular file", domain.ErrValidation)
		}
	}
	const maxConfigBytes = 1 << 20
	f, err := os.Open(cfgPath) //nolint:gosec // Non-symlink path strictly inside resolvedRepo.
	if err != nil {
		if errors.Is(err, os.ErrNotExist) {
			return nil, nil
		}
		return nil, err
	}
	defer func() { _ = f.Close() }()
	data, err := io.ReadAll(io.LimitReader(f, maxConfigBytes+1))
	if err != nil {
		return nil, err
	}
	if len(data) > maxConfigBytes {
		return nil, fmt.Errorf("%w: .vflow/config.yaml exceeds 1 MiB limit", domain.ErrValidation)
	}
	var cfg ProjectConfigDraft
	if err := yaml.Unmarshal(data, &cfg); err != nil {
		return nil, err
	}
	return cfg.Verification.Commands, nil
}

// GenerateConfigDraftYAML returns an editable .vflow/config.yaml draft matching the detected stack.
func GenerateConfigDraftYAML(repoPath string) (string, []string, error) {
	stack := DetectStack(repoPath)
	draft := ProjectConfigDraft{
		SchemaVersion:  "1.0",
		Stack:          stack,
		MaxConcurrency: 2,
	}

	for _, s := range stack {
		switch s {
		case "go":
			draft.Verification.Commands = append(draft.Verification.Commands,
				CheckSpec{Level: "static", Name: "go-vet", Command: "go vet ./...", Required: true},
				CheckSpec{Level: "unit", Name: "go-test", Command: "go test ./...", Required: true},
			)
		case "bun":
			draft.Verification.Commands = append(draft.Verification.Commands,
				CheckSpec{Level: "unit", Name: "bun-test", Command: "bun test", Required: false},
			)
		case "rust":
			draft.Verification.Commands = append(draft.Verification.Commands,
				CheckSpec{Level: "build", Name: "cargo-check", Command: "cargo check", Required: true},
			)
		case "python":
			draft.Verification.Commands = append(draft.Verification.Commands,
				CheckSpec{Level: "unit", Name: "pytest", Command: "pytest", Required: true},
			)
		}
	}

	if len(draft.Verification.Commands) == 0 {
		draft.Verification.Commands = append(draft.Verification.Commands,
			CheckSpec{Level: "diff_review", Name: "diff-present", Command: "git status --short", Required: true},
		)
	}

	b, err := yaml.Marshal(draft)
	if err != nil {
		return "", stack, err
	}
	return string(b), stack, nil
}
