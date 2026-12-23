package verification

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"os/exec"
	"strings"
	"time"

	"github.com/google/uuid"

	"github.com/victorcarrillodev/v-flow/internal/domain"
)

// Engine runs deterministic verification checks across the 7 standard levels
// and produces immutable VerificationReports separate from agent summaries.
type Engine struct {
	artifacts domain.ArtifactStore
	checks    []CheckSpec
}

// NewEngine creates a VerificationEngine. If checks is empty, a diff_review check runs.
func NewEngine(artifacts domain.ArtifactStore, checks []CheckSpec) *Engine {
	return &Engine{artifacts: artifacts, checks: checks}
}

// Verify runs configured checks inside ws.WorktreePath (or returns a diff_review check).
func (e *Engine) Verify(ctx context.Context, task domain.Task, ws domain.Workspace, diff domain.DiffReport) (domain.VerificationReport, error) {
	specs := e.checks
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
			cmdCtx, cancel := context.WithTimeout(ctx, 2*time.Minute)
			cmd := exec.CommandContext(cmdCtx, "/bin/sh", "-c", sp.Command) //nolint:gosec // Explicit verification check from .vflow/config.yaml.
			cmd.Dir = ws.WorktreePath
			var out bytes.Buffer
			cmd.Stdout = &out
			cmd.Stderr = &out
			err := cmd.Run()
			cancel()
			summary = strings.TrimSpace(out.String())
			if len(summary) > 400 {
				summary = summary[:400] + "...(truncated)"
			}
			if err != nil {
				var ee *exec.ExitError
				if errors.As(err, &ee) {
					exitCode = ee.ExitCode()
				} else {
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
		_, sha, err := e.artifacts.Save(ctx, task.ProjectID, ws.RunID, "verification.log", []byte(logBuf.String()))
		if err == nil {
			rep.ArtifactSHA = sha
		}
	}
	return rep, nil
}
