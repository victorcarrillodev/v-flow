package cliagent

import (
	"context"
	"fmt"
	"os/exec"
	"strings"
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
	spec Spec
}

// New creates a CLI agent adapter from spec.
func New(spec Spec) *Adapter {
	return &Adapter{spec: spec}
}

func (a *Adapter) binary() string {
	if a.spec.BinaryPath != "" {
		return a.spec.BinaryPath
	}
	return a.spec.DefaultBinary
}

func (a *Adapter) Describe() domain.AgentDescriptor {
	return domain.AgentDescriptor{
		ID:              a.spec.ID,
		Name:            a.spec.Name,
		AdapterType:     a.spec.AdapterType,
		NetworkRequired: a.spec.NetworkRequired,
		Capabilities:    append([]string(nil), a.spec.Capabilities...),
	}
}

func (a *Adapter) Detect(ctx context.Context) (domain.DetectResult, error) {
	bin := a.binary()
	path, err := exec.LookPath(bin)
	if err != nil {
		return domain.DetectResult{
			Available: false,
			Detail:    fmt.Sprintf("binary %q not found in PATH", bin),
		}, nil
	}

	version := "unknown"
	vArgs := a.spec.VersionArgs
	if len(vArgs) == 0 {
		vArgs = []string{"--version"}
	}
	vCtx, cancel := context.WithTimeout(ctx, 3*time.Second)
	defer cancel()
	out, err := exec.CommandContext(vCtx, path, vArgs...).CombinedOutput()
	if err == nil {
		first := strings.TrimSpace(strings.Split(string(out), "\n")[0])
		if first != "" {
			version = first
		}
	}

	return domain.DetectResult{
		Available:  true,
		BinaryPath: path,
		Version:    version,
		Detail:     "detected",
	}, nil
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
	path, err := exec.LookPath(bin)
	if err != nil {
		return nil, fmt.Errorf("%w: binary %q not found", domain.ErrAgentUnavailable, bin)
	}

	var args []string
	if a.spec.BuildArgs != nil {
		args = a.spec.BuildArgs(req)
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

// NewGeneric returns a configurable generic CLI adapter using {{prompt}} and {{workdir}} placeholders.
func NewGeneric(id, binaryPath string, argTemplate []string, networkRequired bool) *Adapter {
	if id == "" {
		id = "generic-cli"
	}
	return New(Spec{
		ID:              id,
		Name:            "Generic CLI Adapter",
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
			for i, a := range argTemplate {
				a = strings.ReplaceAll(a, "{{prompt}}", req.Prompt)
				a = strings.ReplaceAll(a, "{{workdir}}", req.WorkDir)
				out[i] = a
			}
			return out
		},
	})
}
