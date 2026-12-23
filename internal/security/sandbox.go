package security

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"syscall"
	"time"

	"github.com/victorcarrillodev/v-flow/adapters/agents/clibase"
	"github.com/victorcarrillodev/v-flow/internal/domain"
)

// SandboxRequest describes a contained subprocess execution.
type SandboxRequest struct {
	WorkDir      string
	Binary       string
	Args         []string
	EnvAllowlist []string
	ExtraEnv     map[string]string
	Timeout      time.Duration
}

// SandboxResult holds the outcome of a sandboxed command.
type SandboxResult struct {
	ExitCode int
	Stdout   string
	Stderr   string
}

// ExecutionSandbox is the port isolating agent/verification commands (ADR-008).
type ExecutionSandbox interface {
	Run(ctx context.Context, req SandboxRequest) (SandboxResult, error)
}

// WorktreeProcessSandbox isolates execution inside a managed root directory with
// filtered environment variables, hard timeouts, and process-group cleanup.
type WorktreeProcessSandbox struct {
	allowedRoot string
}

// NewWorktreeProcessSandbox creates a sandbox confined to allowedRoot.
func NewWorktreeProcessSandbox(allowedRoot string) *WorktreeProcessSandbox {
	return &WorktreeProcessSandbox{allowedRoot: filepath.Clean(allowedRoot)}
}

// Run executes req only if req.WorkDir resides strictly inside allowedRoot.
func (s *WorktreeProcessSandbox) Run(ctx context.Context, req SandboxRequest) (SandboxResult, error) {
	if req.Binary == "" {
		return SandboxResult{}, fmt.Errorf("%w: sandbox binary is required", domain.ErrValidation)
	}
	cleanDir := filepath.Clean(req.WorkDir)
	prefix := s.allowedRoot + string(os.PathSeparator)
	if cleanDir != s.allowedRoot && !strings.HasPrefix(cleanDir, prefix) {
		return SandboxResult{}, fmt.Errorf("%w: sandbox workdir %q escapes root %q", domain.ErrValidation, req.WorkDir, s.allowedRoot)
	}
	// Resolve symlinks to prevent symlink-based escape outside allowedRoot.
	resolvedRoot, rootErr := filepath.EvalSymlinks(s.allowedRoot)
	if rootErr == nil {
		if resolvedDir, dirErr := filepath.EvalSymlinks(cleanDir); dirErr == nil {
			rPrefix := resolvedRoot + string(os.PathSeparator)
			if resolvedDir != resolvedRoot && !strings.HasPrefix(resolvedDir, rPrefix) {
				return SandboxResult{}, fmt.Errorf("%w: sandbox workdir symlink %q escapes root %q", domain.ErrValidation, req.WorkDir, s.allowedRoot)
			}
			cleanDir = resolvedDir
		}
	}
	if err := os.MkdirAll(cleanDir, 0o700); err != nil {
		return SandboxResult{}, fmt.Errorf("create sandbox workdir: %w", err)
	}

	timeout := req.Timeout
	if timeout <= 0 {
		timeout = 60 * time.Second
	}
	runCtx, cancel := context.WithTimeout(ctx, timeout)
	defer cancel()

	cmd := exec.CommandContext(runCtx, req.Binary, req.Args...) //nolint:gosec // Sandbox explicitly runs configured commands with filtered env.
	cmd.Dir = cleanDir
	cmd.Env = clibase.FilterEnv(os.Environ(), req.EnvAllowlist, req.ExtraEnv)
	cmd.SysProcAttr = &syscall.SysProcAttr{Setpgid: true}
	cmd.Cancel = func() error {
		if cmd.Process == nil {
			return nil
		}
		return syscall.Kill(-cmd.Process.Pid, syscall.SIGKILL)
	}

	var stdout, stderr bytes.Buffer
	cmd.Stdout = &stdout
	cmd.Stderr = &stderr
	err := cmd.Run()

	res := SandboxResult{
		Stdout: stdout.String(),
		Stderr: stderr.String(),
	}
	if err != nil {
		var exitErr *exec.ExitError
		if errors.As(err, &exitErr) {
			res.ExitCode = exitErr.ExitCode()
		} else {
			res.ExitCode = -1
		}
		return res, fmt.Errorf("sandbox exec failed: %w", err)
	}
	return res, nil
}
