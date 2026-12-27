package scheduler

import (
	"context"
	"errors"
	"fmt"
	"sync"

	"github.com/victorcarrillodev/v-flow/internal/domain"
)

// TaskRunner executes a single task attempt and returns an error on failure.
type TaskRunner func(ctx context.Context, task domain.Task) error

// Store persists task transitions and fallback approval requests.
type Store interface {
	UpdateTaskStatus(ctx context.Context, id string, status domain.TaskStatus, agentID string, retryCount int) error
	CreateApproval(ctx context.Context, a domain.Approval) (domain.Approval, error)
}

// FallbackFinder locates compatible alternate agents when the assigned agent is unavailable.
type FallbackFinder interface {
	FindFallbackCandidates(ctx context.Context, requiredCaps []string, excludeIDs map[string]bool) ([]domain.Agent, error)
}

// Scheduler dispatches DAG tasks with bounded concurrency, retries, and fallback approval gates.
type Scheduler struct {
	maxConcurrency int
	store          Store
	bus            domain.EventBus
	fallbacks      FallbackFinder
}

// New creates a Scheduler enforcing maxConcurrency >= 1 (default 2).
func New(maxConcurrency int, store Store, bus domain.EventBus, fallbacks FallbackFinder) *Scheduler {
	if maxConcurrency < 1 {
		maxConcurrency = 2
	}
	return &Scheduler{
		maxConcurrency: maxConcurrency,
		store:          store,
		bus:            bus,
		fallbacks:      fallbacks,
	}
}

// RunDAG executes all tasks respecting dependency edges and maxConcurrency.
func (s *Scheduler) RunDAG(ctx context.Context, tasks []domain.Task, deps []domain.TaskDependency, runner TaskRunner) error {
	if _, err := domain.ValidateTaskDAG(tasks, deps); err != nil {
		return err
	}

	taskMap := make(map[string]domain.Task, len(tasks))
	remainingDeps := make(map[string]map[string]bool, len(tasks))
	dependents := make(map[string][]string, len(tasks))
	for _, t := range tasks {
		taskMap[t.ID] = t
		remainingDeps[t.ID] = make(map[string]bool)
	}
	for _, d := range deps {
		remainingDeps[d.TaskID][d.DependsOnID] = true
		dependents[d.DependsOnID] = append(dependents[d.DependsOnID], d.TaskID)
	}

	type outcome struct {
		taskID string
		err    error
	}

	var (
		mu       sync.Mutex
		wg       sync.WaitGroup
		doneCnt  int
		inFlight = make(map[string]bool)
		sem      = make(chan struct{}, s.maxConcurrency)
		resCh    = make(chan outcome, len(tasks))
	)

	dispatchReady := func() {
		mu.Lock()
		defer mu.Unlock()
		for id, t := range taskMap {
			if inFlight[id] || len(remainingDeps[id]) > 0 {
				continue
			}
			inFlight[id] = true
			wg.Add(1)
			go func(task domain.Task) {
				defer wg.Done()
				select {
				case sem <- struct{}{}:
				case <-ctx.Done():
					return
				}
				defer func() { <-sem }()
				err := s.executeWithRetries(ctx, task, runner)
				select {
				case resCh <- outcome{taskID: task.ID, err: err}:
				case <-ctx.Done():
				}
			}(t)
		}
	}

	dispatchReady()

	var firstErr error
	skipped := make(map[string]bool)
	markDependentsBlocked := func(rootID string) {
		mu.Lock()
		defer mu.Unlock()
		queue := append([]string(nil), dependents[rootID]...)
		for len(queue) > 0 {
			cur := queue[0]
			queue = queue[1:]
			if inFlight[cur] || skipped[cur] {
				continue
			}
			skipped[cur] = true
			doneCnt++
			if s.store != nil {
				t := taskMap[cur]
				_ = s.store.UpdateTaskStatus(ctx, cur, domain.TaskBlocked, t.AssignedAgentID, t.RetryCount)
			}
			s.emit(ctx, taskMap[cur], "task.blocked", map[string]string{"blocked_by": rootID})
			queue = append(queue, dependents[cur]...)
		}
	}

	for doneCnt < len(tasks) {
		select {
		case <-ctx.Done():
			wg.Wait()
			return ctx.Err()
		case res := <-resCh:
			doneCnt++
			if res.err != nil {
				if firstErr == nil {
					firstErr = res.err
				}
				markDependentsBlocked(res.taskID)
				continue
			}
			mu.Lock()
			for _, child := range dependents[res.taskID] {
				delete(remainingDeps[child], res.taskID)
			}
			mu.Unlock()
			dispatchReady()
		}
	}

	return firstErr
}

func (s *Scheduler) executeWithRetries(ctx context.Context, task domain.Task, runner TaskRunner) error {
	attempts := task.MaxRetries + 1
	if attempts < 1 {
		attempts = 1
	}

	for attempt := 1; attempt <= attempts; attempt++ {
		if ctx.Err() != nil {
			return ctx.Err()
		}

		err := runner(ctx, task)
		if err == nil {
			return nil
		}

		// Constitution P5 / ADR-007: fallback agent switching requires explicit human approval.
		if errors.Is(err, domain.ErrAgentUnavailable) {
			return s.requestFallbackApproval(ctx, task, err)
		}

		if attempt < attempts {
			task.RetryCount = attempt
			if s.store != nil {
				_ = s.store.UpdateTaskStatus(ctx, task.ID, domain.TaskRetrying, task.AssignedAgentID, attempt)
			}
			s.emit(ctx, task, "task.retrying", map[string]string{"attempt": fmt.Sprintf("%d", attempt), "error": err.Error()})
			continue
		}
		return err
	}
	return nil
}

func (s *Scheduler) requestFallbackApproval(ctx context.Context, task domain.Task, cause error) error {
	if s.store != nil {
		_ = s.store.UpdateTaskStatus(ctx, task.ID, domain.TaskNeedsApproval, task.AssignedAgentID, task.RetryCount)
	}
	payload := map[string]string{
		"failed_agent": task.AssignedAgentID,
		"cause":        cause.Error(),
	}
	if s.fallbacks != nil {
		exclude := map[string]bool{task.AssignedAgentID: true}
		cands, err := s.fallbacks.FindFallbackCandidates(ctx, task.RequiredCaps, exclude)
		if err == nil && len(cands) > 0 {
			payload["suggested_agent"] = cands[0].ID
		}
	}
	if s.store != nil {
		app, err := s.store.CreateApproval(ctx, domain.Approval{
			ProjectID:   task.ProjectID,
			ExecutionID: task.ExecutionID,
			TaskID:      task.ID,
			GateType:    domain.GateFallbackAgentSwitch,
			Status:      domain.ApprovalPending,
			RiskLevel:   "high",
			Reason:      "assigned agent unavailable; approval required before switching provider",
			Payload:     payload,
		})
		if err == nil {
			payload["approval_id"] = app.ID
		}
	}
	s.emit(ctx, task, "approval.requested", payload)
	return fmt.Errorf("%w: fallback agent switch for task %s", domain.ErrApprovalRequired, task.ID)
}

func (s *Scheduler) emit(ctx context.Context, task domain.Task, evtType string, payload map[string]string) {
	if s.bus == nil {
		return
	}
	_, _ = s.bus.Publish(ctx, domain.Event{
		ProjectID:   task.ProjectID,
		ExecutionID: task.ExecutionID,
		TaskID:      task.ID,
		Actor:       "system:scheduler",
		Type:        evtType,
		Payload:     payload,
	})
}
