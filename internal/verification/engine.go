package verification

import (
	"context"
	"fmt"
	"strings"
	"time"
	"unicode/utf8"

	"github.com/google/uuid"

	"github.com/victorcarrillodev/v-flow/internal/domain"
	"github.com/victorcarrillodev/v-flow/internal/security"
)

// Engine runs deterministic verification checks across the 7 standard levels
// and produces immutable VerificationReports separate from agent summaries.
type Engine struct {
	artifacts domain.ArtifactStore
	checks    []CheckSpec
	sandbox   security.ExecutionSandbox
	redactor  domain.SecretRedactor
}

// NewEngine creates a VerificationEngine. If checks is empty, it loads .vflow/config.yaml
// from the worktree before falling back to diff_review.
func NewEngine(artifacts domain.ArtifactStore, checks []CheckSpec) *Engine {
	return &Engine{artifacts: artifacts, checks: checks}
}

// SetSecurity configures sandboxed execution and secret redaction for verification commands.
func (e *Engine) SetSecurity(sandbox security.ExecutionSandbox, redactor domain.SecretRedactor) {
	e.sandbox = sandbox
	e.redactor = redactor
}

// Verify runs configured checks inside ws.WorktreePath (or falls back to diff_review).
// Verification commands are loaded exclusively from the trusted base repository (ws.RepoPath),
// never from the agent-writable worktree.
func (e *Engine) Verify(ctx context.Context, task domain.Task, ws domain.Workspace, diff domain.DiffReport) (domain.VerificationReport, error) {
	specs, err := e.resolveSpecs(ws.RepoPath)
	if err != nil {
		return domain.VerificationReport{}, err
	}

	var results []domain.VerificationCheck
	var logBuf strings.Builder
	allPassed := true
	anyFailed := false

	for _, sp := range specs {
		if err := ctx.Err(); err != nil {
			return domain.VerificationReport{}, err
		}
		check, fullOutput := e.runSingleCheck(ctx, sp, ws, diff)
		if !check.Passed {
			allPassed = false
			if sp.Required {
				anyFailed = true
			}
		}
		results = append(results, check)
		fmt.Fprintf(&logBuf, "[%s] %s (exit=%d, %dms)\n%s\n\n", check.Level, check.Name, check.ExitCode, check.DurationMs, fullOutput)
	}

	status := "passed"
	summary := fmt.Sprintf("all %d check(s) passed", len(results))
	if anyFailed {
		status = "failed"
		summary = "one or more required verification checks failed"
	} else if !allPassed {
		status = "partial"
		summary = "optional verification check(s) failed"
	}

	rep := domain.VerificationReport{
		ID:        uuid.NewString(),
		ProjectID: task.ProjectID,
		RunID:     ws.RunID,
		TaskID:    task.ID,
		Status:    status,
		Checks:    results,
		Summary:   summary,
		CreatedAt: time.Now().UTC(),
	}

	if e.artifacts != nil && ws.RunID != "" {
		logBytes := logBuf.String()
		if e.redactor != nil {
			logBytes = e.redactor.Redact(logBytes)
		}
		_, sha, err := e.artifacts.Save(ctx, task.ProjectID, ws.RunID, "verification.log", []byte(logBytes))
		if err == nil {
			rep.ArtifactSHA = sha
		}
	}
	return rep, nil
}

func (e *Engine) resolveSpecs(repoPath string) ([]CheckSpec, error) {
	if len(e.checks) > 0 {
		return e.checks, nil
	}
	if repoPath != "" {
		loaded, err := LoadProjectChecks(repoPath)
		if err != nil {
			return nil, err
		}
		if len(loaded) > 0 {
			return loaded, nil
		}
	}
	return []CheckSpec{{Level: "diff_review", Name: "diff-review", Command: "git status --short", Required: true}}, nil
}

func truncateUTF8(s string, maxBytes int) string {
	if len(s) <= maxBytes {
		return s
	}
	i := maxBytes
	for i > 0 && !utf8.RuneStart(s[i]) {
		i--
	}
	return s[:i] + "...(truncated)"
}

func (e *Engine) runSingleCheck(ctx context.Context, sp CheckSpec, ws domain.Workspace, diff domain.DiffReport) (domain.VerificationCheck, string) {
	t0 := time.Now()
	exitCode := 0
	fullOutput := ""

	if sp.Level == "diff_review" && ws.WorktreePath == "" {
		fullOutput = fmt.Sprintf("%d file(s) changed", len(diff.Files))
	} else if ws.WorktreePath == "" {
		exitCode = -1
		fullOutput = "verification error: empty worktree path"
	} else {
		sb := e.sandbox
		if sb == nil {
			sb = security.NewWorktreeProcessSandbox(ws.WorktreePath)
		}
		res, err := sb.Run(ctx, security.SandboxRequest{
			WorkDir: ws.WorktreePath,
			Binary:  "/bin/sh",
			Args:    []string{"-c", sp.Command},
			Timeout: 2 * time.Minute,
		})
		fullOutput = strings.TrimSpace(res.Stdout + "\n" + res.Stderr)
		if e.redactor != nil {
			fullOutput = e.redactor.Redact(fullOutput)
		}
		if err != nil {
			exitCode = res.ExitCode
			if exitCode == 0 {
				exitCode = -1
			}
		}
	}

	return domain.VerificationCheck{
		Level:      sp.Level,
		Name:       sp.Name,
		Command:    sp.Command,
		ExitCode:   exitCode,
		Passed:     exitCode == 0,
		DurationMs: time.Since(t0).Milliseconds(),
		LogSummary: truncateUTF8(fullOutput, 400),
	}, fullOutput
}
