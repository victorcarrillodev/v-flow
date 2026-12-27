package cliagent

import (
	"context"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"
	"syscall"
	"time"

	"github.com/victorcarrillodev/v-flow/adapters/agents/clibase"
	"github.com/victorcarrillodev/v-flow/internal/domain"
)

// Spec defines how a real CLI agent adapter detects and invokes its binary.
type Spec struct {
	ID              string
	Name            string
	AdapterType     string
	DefaultBinary   string
	BinaryPath      string
	VersionArgs     []string
	NetworkRequired bool
	Capabilities    []string
	BuildArgs       func(req domain.AgentRunRequest) []string
}

// Adapter wraps a CLI-based coding agent on top of the shared clibase runner.
type Adapter struct {
	mu   sync.RWMutex
	spec Spec
}

// New creates a CLI agent adapter from spec.
func New(spec Spec) *Adapter {
	return &Adapter{spec: spec}
}

// SetBinaryPath updates the configured binary path override safely at runtime.
func (a *Adapter) SetBinaryPath(path string) {
	a.mu.Lock()
	defer a.mu.Unlock()
	a.spec.BinaryPath = strings.TrimSpace(path)
}

func (a *Adapter) binary() string {
	a.mu.RLock()
	defer a.mu.RUnlock()
	if a.spec.BinaryPath != "" {
		return a.spec.BinaryPath
	}
	return a.spec.DefaultBinary
}

func (a *Adapter) Describe() domain.AgentDescriptor {
	a.mu.RLock()
	defer a.mu.RUnlock()
	return domain.AgentDescriptor{
		ID:              a.spec.ID,
		Name:            a.spec.Name,
		AdapterType:     a.spec.AdapterType,
		NetworkRequired: a.spec.NetworkRequired,
		Capabilities:    append([]string(nil), a.spec.Capabilities...),
	}
}

// resolveBinary locates bin via PATH first, then probes standard user bin directories
// so desktop-launched daemons still find CLIs installed outside minimal login PATHs.
func resolveBinary(bin string) (string, error) {
	if bin == "" {
		return "", fmt.Errorf("empty binary name")
	}
	if strings.ContainsRune(bin, filepath.Separator) {
		absBin, absErr := filepath.Abs(bin)
		if absErr != nil {
			return "", absErr
		}
		info, err := os.Stat(absBin)
		if err != nil {
			return "", err
		}
		if info.IsDir() || info.Mode()&0o111 == 0 {
			return "", fmt.Errorf("%q is not executable", absBin)
		}
		return absBin, nil
	}
	if path, err := exec.LookPath(bin); err == nil {
		return path, nil
	}
	for _, dir := range commonUserBinDirs() {
		candidate := filepath.Join(dir, bin)
		info, err := os.Stat(candidate)
		if err == nil && !info.IsDir() && info.Mode()&0o111 != 0 {
			return candidate, nil
		}
	}
	return "", fmt.Errorf("binary %q not found in PATH or common user bin dirs", bin)
}

func commonUserBinDirs() []string {
	home, err := os.UserHomeDir()
	if err != nil || home == "" {
		return []string{"/usr/local/bin"}
	}
	dirs := []string{
		filepath.Join(home, ".local", "bin"),
		filepath.Join(home, ".bun", "bin"),
		filepath.Join(home, ".npm-global", "bin"),
		filepath.Join(home, ".local", "share", "pnpm"),
		filepath.Join(home, ".cargo", "bin"),
		filepath.Join(home, ".volta", "bin"),
		filepath.Join(home, ".opencode", "bin"),
		filepath.Join(home, ".gemini", "antigravity-cli", "bin"),
		"/usr/local/bin",
	}
	if matches, err := filepath.Glob(filepath.Join(home, ".nvm", "versions", "node", "*", "bin")); err == nil {
		dirs = append(dirs, matches...)
	}
	return dirs
}

func (a *Adapter) Detect(ctx context.Context) (domain.DetectResult, error) {
	bin := a.binary()
	path, err := resolveBinary(bin)
	if err != nil {
		return domain.DetectResult{
			Available: false,
			Detail:    err.Error(),
		}, nil
	}

	vArgs := a.spec.VersionArgs
	if len(vArgs) == 0 {
		vArgs = []string{"--version"}
	}
	vCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
	defer cancel()
	cmd := exec.CommandContext(vCtx, path, vArgs...)
	cmd.Env = clibase.FilterEnv(os.Environ(), nil, nil)
	cmd.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}
	cmd.WaitDelay = 1 * time.Second
	cmd.Cancel = func() error {
		if cmd.Process == nil {
			return nil
		}
		return syscall.Kill(-cmd.Process.Pid, syscall.SIGKILL)
	}
	out, err := cmd.CombinedOutput()
	first := firstNonEmptyLine(string(out))
	if err != nil {
		detail := first
		if detail == "" {
			detail = fmt.Sprintf("version check failed: %v", err)
		}
		return domain.DetectResult{
			Available:  false,
			BinaryPath: path,
			Version:    "",
			Detail:     detail,
		}, nil
	}

	version := first
	if version == "" {
		version = "unknown"
	}
	return domain.DetectResult{
		Available:  true,
		BinaryPath: path,
		Version:    version,
		Detail:     "detected",
	}, nil
}

func firstNonEmptyLine(raw string) string {
	for _, line := range strings.Split(raw, "\n") {
		trimmed := strings.TrimSpace(line)
		if trimmed != "" {
			return trimmed
		}
	}
	return ""
}

func (a *Adapter) ValidateConfig(cfg map[string]string) error {
	if cfg["binary_path"] != "" && strings.ContainsAny(cfg["binary_path"], "\x00\n\r") {
		return fmt.Errorf("%w: invalid binary_path", domain.ErrValidation)
	}
	return nil
}

func (a *Adapter) HealthCheck(ctx context.Context) (domain.HealthResult, error) {
	det, err := a.Detect(ctx)
	if err != nil {
		return domain.HealthResult{Healthy: false, Detail: err.Error()}, nil
	}
	if !det.Available {
		return domain.HealthResult{Healthy: false, Detail: det.Detail}, nil
	}
	return domain.HealthResult{Healthy: true, Detail: det.Version}, nil
}

func (a *Adapter) StartRun(ctx context.Context, req domain.AgentRunRequest) (domain.AgentRunHandle, error) {
	bin := a.binary()
	path, err := resolveBinary(bin)
	if err != nil {
		return nil, fmt.Errorf("%w: %w", domain.ErrAgentUnavailable, err)
	}

	a.mu.RLock()
	buildArgs := a.spec.BuildArgs
	a.mu.RUnlock()

	var args []string
	if buildArgs != nil {
		args = buildArgs(req)
	} else {
		args = []string{req.Prompt}
	}

	timeout := time.Duration(req.TimeoutSeconds) * time.Second
	if timeout <= 0 {
		timeout = 5 * time.Minute
	}

	return clibase.Start(ctx, clibase.CommandSpec{
		Binary:       path,
		Args:         args,
		WorkDir:      req.WorkDir,
		EnvAllowlist: req.EnvAllowlist,
		ExtraEnv:     req.ExtraEnv,
		Timeout:      timeout,
	})
}

// NewClaude returns the Claude Code CLI adapter.
func NewClaude(binaryPath string) *Adapter {
	return New(Spec{
		ID:              "claude",
		Name:            "Claude Code CLI",
		AdapterType:     "claude",
		DefaultBinary:   "claude",
		BinaryPath:      binaryPath,
		NetworkRequired: true,
		Capabilities:    []string{"code", "plan", "stream-json"},
		BuildArgs: func(req domain.AgentRunRequest) []string {
			if req.Mode == "plan" {
				return []string{"-p", req.Prompt, "--output-format", "json", "--permission-mode", "plan"}
			}
			return []string{"-p", req.Prompt, "--output-format", "stream-json", "--verbose"}
		},
	})
}

// NewOpenCode returns the OpenCode CLI adapter.
func NewOpenCode(binaryPath string) *Adapter {
	return New(Spec{
		ID:              "opencode",
		Name:            "OpenCode CLI",
		AdapterType:     "opencode",
		DefaultBinary:   "opencode",
		BinaryPath:      binaryPath,
		NetworkRequired: true,
		Capabilities:    []string{"code", "plan", "json"},
		BuildArgs: func(req domain.AgentRunRequest) []string {
			return []string{"run", req.Prompt, "--format", "json"}
		},
	})
}

// NewCodex returns the Codex CLI adapter.
func NewCodex(binaryPath string) *Adapter {
	return New(Spec{
		ID:              "codex",
		Name:            "Codex CLI",
		AdapterType:     "codex",
		DefaultBinary:   "codex",
		BinaryPath:      binaryPath,
		NetworkRequired: true,
		Capabilities:    []string{"code", "plan", "json"},
		BuildArgs: func(req domain.AgentRunRequest) []string {
			if req.Mode == "plan" {
				return []string{"exec", "--sandbox", "read-only", "--json", req.Prompt}
			}
			return []string{"exec", "--json", req.Prompt}
		},
	})
}

// NewGemini returns the Gemini CLI adapter.
func NewGemini(binaryPath string) *Adapter {
	return New(Spec{
		ID:              "gemini",
		Name:            "Gemini CLI",
		AdapterType:     "gemini",
		DefaultBinary:   "gemini",
		BinaryPath:      binaryPath,
		NetworkRequired: true,
		Capabilities:    []string{"code", "plan", "json"},
		BuildArgs: func(req domain.AgentRunRequest) []string {
			return []string{"-p", req.Prompt, "--output-format", "json"}
		},
	})
}

// NewAntigravity returns the Antigravity CLI (agy) adapter.
func NewAntigravity(binaryPath string) *Adapter {
	return New(Spec{
		ID:              "antigravity",
		Name:            "Antigravity CLI",
		AdapterType:     "antigravity",
		DefaultBinary:   "agy",
		BinaryPath:      binaryPath,
		NetworkRequired: true,
		Capabilities:    []string{"code", "plan", "stream-json"},
		BuildArgs: func(req domain.AgentRunRequest) []string {
			if req.Mode == "plan" {
				return []string{"-p", req.Prompt, "--output-format", "json", "--mode", "plan"}
			}
			return []string{"-p", req.Prompt, "--output-format", "stream-json"}
		},
	})
}

// NewAider returns the Aider CLI adapter.
func NewAider(binaryPath string) *Adapter {
	return New(Spec{
		ID:              "aider",
		Name:            "Aider CLI",
		AdapterType:     "aider",
		DefaultBinary:   "aider",
		BinaryPath:      binaryPath,
		NetworkRequired: true,
		Capabilities:    []string{"code", "plan"},
		BuildArgs: func(req domain.AgentRunRequest) []string {
			if req.Mode == "plan" {
				return []string{"--message", req.Prompt, "--chat-mode", "ask", "--yes-always", "--no-stream"}
			}
			return []string{"--message", req.Prompt, "--yes-always", "--no-auto-commits", "--no-stream"}
		},
	})
}

// NewCursor returns the Cursor Agent CLI adapter.
func NewCursor(binaryPath string) *Adapter {
	return New(Spec{
		ID:              "cursor",
		Name:            "Cursor Agent CLI",
		AdapterType:     "cursor",
		DefaultBinary:   "cursor-agent",
		BinaryPath:      binaryPath,
		NetworkRequired: true,
		Capabilities:    []string{"code", "plan", "stream-json"},
		BuildArgs: func(req domain.AgentRunRequest) []string {
			if req.Mode == "plan" {
				return []string{"-p", req.Prompt, "--output-format", "json"}
			}
			return []string{"-p", req.Prompt, "--output-format", "stream-json"}
		},
	})
}

// NewCopilot returns the GitHub Copilot CLI adapter.
func NewCopilot(binaryPath string) *Adapter {
	return New(Spec{
		ID:              "copilot",
		Name:            "GitHub Copilot CLI",
		AdapterType:     "copilot",
		DefaultBinary:   "copilot",
		BinaryPath:      binaryPath,
		NetworkRequired: true,
		Capabilities:    []string{"code", "plan"},
		BuildArgs: func(req domain.AgentRunRequest) []string {
			return []string{"-p", req.Prompt}
		},
	})
}

// NewQwen returns the Qwen Code CLI adapter.
func NewQwen(binaryPath string) *Adapter {
	return New(Spec{
		ID:              "qwen",
		Name:            "Qwen Code CLI",
		AdapterType:     "qwen",
		DefaultBinary:   "qwen",
		BinaryPath:      binaryPath,
		NetworkRequired: true,
		Capabilities:    []string{"code", "plan", "json"},
		BuildArgs: func(req domain.AgentRunRequest) []string {
			return []string{"-p", req.Prompt, "--output-format", "json"}
		},
	})
}

// NewGeneric returns a configurable generic CLI adapter using {{prompt}} and {{workdir}} placeholders.
func NewGeneric(id, binaryPath string, argTemplate []string, networkRequired bool) *Adapter {
	return NewGenericWithName(id, "Generic CLI Adapter", binaryPath, argTemplate, networkRequired)
}

// NewGenericWithName creates a named generic CLI adapter.
func NewGenericWithName(id, name, binaryPath string, argTemplate []string, networkRequired bool) *Adapter {
	if id == "" {
		id = "generic-cli"
	}
	if name == "" {
		name = "Generic CLI Adapter"
	}
	return New(Spec{
		ID:              id,
		Name:            name,
		AdapterType:     "generic-cli",
		DefaultBinary:   binaryPath,
		BinaryPath:      binaryPath,
		NetworkRequired: networkRequired,
		Capabilities:    []string{"code", "generic"},
		BuildArgs: func(req domain.AgentRunRequest) []string {
			if len(argTemplate) == 0 {
				return []string{req.Prompt}
			}
			out := make([]string, len(argTemplate))
			replacer := strings.NewReplacer("{{prompt}}", req.Prompt, "{{workdir}}", req.WorkDir)
			for i, a := range argTemplate {
				out[i] = replacer.Replace(a)
			}
			return out
		},
	})
}
