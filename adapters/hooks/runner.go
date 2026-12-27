package hooks

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"sync"
	"time"

	"github.com/victorcarrillodev/v-flow/internal/domain"
)

// Native Core hook event names.
const (
	EventBeforePlan      = "before_plan"
	EventAfterPlan       = "after_plan"
	EventBeforeTask      = "before_task"
	EventAfterTask       = "after_task"
	EventBeforeTool      = "before_tool"
	EventAfterTool       = "after_tool"
	EventBeforeIntegrate = "before_integrate"
	EventOnFailure       = "on_failure"
)

const defaultMaxDepth = 3

// Handler executes a native Core hook with bounded recursion depth.
type Handler func(ctx context.Context, event string, payload map[string]string) error

// Runner executes registered native Core hooks with anti-recursion protection.
type Runner struct {
	maxDepth int
	mu       sync.RWMutex
	handlers map[string][]Handler
}

// NewRunner creates a hook runner enforcing maxDepth (default 3).
func NewRunner(maxDepth int) *Runner {
	if maxDepth < 1 {
		maxDepth = defaultMaxDepth
	}
	return &Runner{
		maxDepth: maxDepth,
		handlers: make(map[string][]Handler),
	}
}

// Register attaches handler to a native Core hook event.
func (r *Runner) Register(event string, handler Handler) {
	r.mu.Lock()
	r.handlers[event] = append(r.handlers[event], handler)
	r.mu.Unlock()
}

type depthKey struct{}

// Fire runs all handlers registered for event, rejecting recursive chains past maxDepth.
func (r *Runner) Fire(ctx context.Context, event string, payload map[string]string) error {
	depth, _ := ctx.Value(depthKey{}).(int)
	if depth >= r.maxDepth {
		return fmt.Errorf("%w: hook recursion limit (%d) exceeded on %q", domain.ErrValidation, r.maxDepth, event)
	}

	nextCtx, cancel := context.WithTimeout(context.WithValue(ctx, depthKey{}, depth+1), 10*time.Second)
	defer cancel()

	r.mu.RLock()
	snapshot := append([]Handler(nil), r.handlers[event]...)
	r.mu.RUnlock()

	for _, h := range snapshot {
		if err := h(nextCtx, event, payload); err != nil {
			return fmt.Errorf("hook %s failed: %w", event, err)
		}
	}
	return nil
}

// ExternalHookSource reports detected read-only external hook files without modifying them.
type ExternalHookSource struct {
	Ecosystem string
	Path      string
	ReadOnly  bool
}

// InspectExternalHooks scans known external hook configs strictly read-only.
func InspectExternalHooks(repoPath string) []ExternalHookSource {
	candidates := []struct{ eco, rel string }{
		{"claude", ".claude/settings.json"},
		{"gemini", ".gemini/settings.json"},
		{"opencode", "opencode.json"},
		{"vflow", ".vflow/hooks.json"},
	}
	var out []ExternalHookSource
	for _, c := range candidates {
		full := filepath.Join(filepath.Clean(repoPath), filepath.FromSlash(c.rel))
		if _, err := os.Stat(full); err == nil {
			out = append(out, ExternalHookSource{
				Ecosystem: c.eco,
				Path:      c.rel,
				ReadOnly:  true,
			})
		}
	}
	return out
}
