package mock

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/victorcarrillodev/v-flow/internal/domain"
)

// Adapter is a deterministic offline AgentAdapter used for E2E tests, CI,
// and UI/TUI development without consuming external tokens or network access.
type Adapter struct {
	id string
}

// New creates a new MockAdapter instance.
func New() *Adapter {
	return &Adapter{id: "mock"}
}

func (a *Adapter) Describe() domain.AgentDescriptor {
	return domain.AgentDescriptor{
		ID:              a.id,
		Name:            "Mock Agent (Deterministic)",
		AdapterType:     "mock",
		Version:         "1.0.0-mock",
		NetworkRequired: false,
		Capabilities:    []string{"code", "plan", "offline", "deterministic"},
	}
}

func (a *Adapter) Detect(_ context.Context) (domain.DetectResult, error) {
	return domain.DetectResult{
		Available:  true,
		BinaryPath: "builtin://mock",
		Version:    "1.0.0-mock",
		Detail:     "built-in deterministic offline adapter",
	}, nil
}

func (a *Adapter) ValidateConfig(cfg map[string]string) error {
	if raw, ok := cfg["delay_ms"]; ok && raw != "" {
		ms, err := strconv.Atoi(raw)
		if err != nil || ms < 0 {
			return fmt.Errorf("%w: invalid delay_ms %q", domain.ErrValidation, raw)
		}
	}
	return nil
}

func (a *Adapter) HealthCheck(_ context.Context) (domain.HealthResult, error) {
	return domain.HealthResult{Healthy: true, Detail: "ok"}, nil
}

func (a *Adapter) StartRun(ctx context.Context, req domain.AgentRunRequest) (domain.AgentRunHandle, error) {
	if req.Metadata["fail_with"] == "unavailable" {
		return nil, fmt.Errorf("%w: mock simulated unavailable agent", domain.ErrAgentUnavailable)
	}

	var (
		runCtx context.Context
		cancel context.CancelFunc
	)
	if req.TimeoutSeconds > 0 {
		runCtx, cancel = context.WithTimeout(ctx, time.Duration(req.TimeoutSeconds)*time.Second)
	} else {
		runCtx, cancel = context.WithCancel(ctx)
	}

	h := &mockHandle{
		events: make(chan domain.AgentEvent, 32),
		done:   make(chan struct{}),
		cancel: cancel,
	}

	go h.run(runCtx, req)
	return h, nil
}

type mockHandle struct {
	events   chan domain.AgentEvent
	done     chan struct{}
	cancel   context.CancelFunc
	result   domain.AgentRunResult
	err      error
	stopOnce sync.Once
}

func (h *mockHandle) Events() <-chan domain.AgentEvent { return h.events }

func (h *mockHandle) Wait() (domain.AgentRunResult, error) {
	<-h.done
	return h.result, h.err
}

func (h *mockHandle) Cancel(ctx context.Context) error {
	h.stopOnce.Do(h.cancel)
	select {
	case <-h.done:
		return nil
	case <-ctx.Done():
		return ctx.Err()
	}
}

func (h *mockHandle) run(ctx context.Context, req domain.AgentRunRequest) {
	defer close(h.done)
	defer close(h.events)
	defer h.cancel()

	if err := ctx.Err(); err != nil {
		h.result = domain.AgentRunResult{ExitCode: -1, Summary: "cancelled"}
		h.err = err
		return
	}

	h.emit(ctx, domain.AgentEvent{Type: "progress", Message: "mock run started"})

	if rawDelay := req.Metadata["delay_ms"]; rawDelay != "" {
		if ms, err := strconv.Atoi(rawDelay); err == nil && ms > 0 {
			timer := time.NewTimer(time.Duration(ms) * time.Millisecond)
			select {
			case <-ctx.Done():
				timer.Stop()
				h.result = domain.AgentRunResult{ExitCode: -1, Summary: "cancelled"}
				h.err = ctx.Err()
				return
			case <-timer.C:
			}
		}
	}

	if req.Metadata["fail_with"] == "error" {
		h.emit(ctx, domain.AgentEvent{Type: "error", Message: "simulated mock failure"})
		h.result = domain.AgentRunResult{ExitCode: 1, Summary: "simulated mock failure"}
		h.err = fmt.Errorf("simulated mock failure")
		return
	}

	if req.Mode == "plan" {
		draft := req.Metadata["plan_draft"]
		if draft == "" {
			payload := map[string]any{
				"schema_version": "1.0",
				"summary":        "Mock plan for: " + req.Prompt,
				"tasks": []map[string]any{
					{
						"key":                 "plan-step-1",
						"title":               "Implement core change",
						"prompt":              req.Prompt,
						"acceptance_criteria": []string{"tests pass"},
					},
					{
						"key":                 "plan-step-2",
						"title":               "Verify and polish",
						"depends_on":          []string{"plan-step-1"},
						"acceptance_criteria": []string{"diff reviewed"},
					},
				},
			}
			b, _ := json.Marshal(payload)
			draft = string(b)
		}
		h.emit(ctx, domain.AgentEvent{Type: "stdout", Message: draft})
		h.result = domain.AgentRunResult{
			ExitCode:      0,
			Summary:       draft,
			InputTokens:   20,
			OutputTokens:  40,
			TotalTokens:   60,
			EstimatedCost: 0,
		}
		return
	}

	// Write files into isolated worktree if specified.
	if rawFiles := req.Metadata["write_files"]; rawFiles != "" && req.WorkDir != "" {
		if err := ctx.Err(); err != nil {
			h.result = domain.AgentRunResult{ExitCode: -1, Summary: "cancelled"}
			h.err = err
			return
		}
		var files map[string]string
		if err := json.Unmarshal([]byte(rawFiles), &files); err == nil {
			cleanWorkDir := filepath.Clean(req.WorkDir)
			for rel, content := range files {
				if filepath.IsAbs(rel) {
					continue
				}
				cleanRel := filepath.Clean(filepath.FromSlash(rel))
				if cleanRel == "." || cleanRel == ".." || strings.HasPrefix(cleanRel, ".."+string(os.PathSeparator)) {
					continue
				}
				target := filepath.Join(cleanWorkDir, cleanRel)
				if target != cleanWorkDir && !strings.HasPrefix(target, cleanWorkDir+string(os.PathSeparator)) {
					continue
				}
				if err := os.MkdirAll(filepath.Dir(target), 0o700); err != nil {
					h.result = domain.AgentRunResult{ExitCode: 1}
					h.err = fmt.Errorf("mock mkdir %s: %w", rel, err)
					return
				}
				if err := os.WriteFile(target, []byte(content), 0o600); err != nil {
					h.result = domain.AgentRunResult{ExitCode: 1}
					h.err = fmt.Errorf("mock write %s: %w", rel, err)
					return
				}
				h.emit(ctx, domain.AgentEvent{Type: "tool", Message: "wrote " + rel})
			}
		}
	}

	h.emit(ctx, domain.AgentEvent{
		Type:         "metrics",
		Message:      "mock completed",
		InputTokens:  10,
		OutputTokens: 15,
		TotalTokens:  25,
	})
	h.result = domain.AgentRunResult{
		ExitCode:      0,
		Summary:       "mock completed: " + req.Prompt,
		InputTokens:   10,
		OutputTokens:  15,
		TotalTokens:   25,
		EstimatedCost: 0,
	}
}

func (h *mockHandle) emit(ctx context.Context, evt domain.AgentEvent) {
	select {
	case h.events <- evt:
	case <-ctx.Done():
	}
}
