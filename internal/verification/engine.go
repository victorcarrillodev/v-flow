package verification

import (
	"context"
	"fmt"
	"strings"
	"time"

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
func (e *Engine) Verify(ctx context.Context, task domain.Task, ws domain.Workspace, diff domain.DiffReport) (domain.VerificationReport, error) {
	specs := e.checks
	if len(specs) == 0 {
		for _, candidate := range []string{ws.WorktreePath, ws.RepoPath} {
			if candidate == "" {
				continue
			}
			loaded, err := LoadProjectChecks(candidate)
			if err == nil && len(loaded) > 0 {
				specs = loaded
				break
			}
		}
	}
	if len(specs) == 0 {
		specs = []CheckSpec{{Level: "diff_review", Name: "diff-review", Command: "git status --short", Required: true}}
	}

	var results []domain.VerificationCheck
	var logBuf strings.Builder
	allPassed := true
	anyFailed := false

	for _, sp := range specs {
		t0 := time.Now()
		exitCode := 0
		summary := ""

		if sp.Level == "diff_review" && ws.WorktreePath == "" {
			summary = fmt.Sprintf("%d file(s) changed", len(diff.Files))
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
			combined := strings.TrimSpace(res.Stdout + "\n" + res.Stderr)
			if e.redactor != nil {
				combined = e.redactor.Redact(combined)
			}
			summary = combined
			if len(summary) > 400 {
				summary = summary[:400] + "...(truncated)"
			}
			if err != nil {
				exitCode = res.ExitCode
				if exitCode == 0 {
					exitCode = -1
				}
			}
		}

		passed := exitCode == 0
		if !passed {
			allPassed = false
			if sp.Required {
				anyFailed = true
			}
		}
		dur := time.Since(t0).Milliseconds()
		results = append(results, domain.VerificationCheck{
			Level:      sp.Level,
			Name:       sp.Name,
			Command:    sp.Command,
			ExitCode:   exitCode,
			Passed:     passed,
			DurationMs: dur,
			LogSummary: summary,
		})
		fmt.Fprintf(&logBuf, "[%s] %s (exit=%d, %dms)\n%s\n\n", sp.Level, sp.Name, exitCode, dur, summary)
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
