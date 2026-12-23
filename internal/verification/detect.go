package verification

import (
	"os"
	"path/filepath"

	"gopkg.in/yaml.v3"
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

// LoadProjectChecks reads verification commands declared in <repoOrWorktree>/.vflow/config.yaml.
// Returns nil, nil when no config file exists.
func LoadProjectChecks(repoOrWorktreePath string) ([]CheckSpec, error) {
	if repoOrWorktreePath == "" {
		return nil, nil
	}
	cfgPath := filepath.Join(filepath.Clean(repoOrWorktreePath), ".vflow", "config.yaml")
	data, err := os.ReadFile(cfgPath) //nolint:gosec // Explicitly reads project .vflow/config.yaml.
	if err != nil {
		if os.IsNotExist(err) {
			return nil, nil
		}
		return nil, err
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
