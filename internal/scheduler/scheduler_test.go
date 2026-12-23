package scheduler_test

import (
	"context"
	"errors"
	"sync/atomic"
	"testing"
	"time"

	"github.com/victorcarrillodev/v-flow/internal/domain"
	"github.com/victorcarrillodev/v-flow/internal/scheduler"
)

type fakeStore struct {
	approvals []domain.Approval
}

func (f *fakeStore) UpdateTaskStatus(context.Context, string, domain.TaskStatus, string, int) error {
	return nil
}

func (f *fakeStore) CreateApproval(_ context.Context, a domain.Approval) (domain.Approval, error) {
	a.ID = "app-fallback-1"
	f.approvals = append(f.approvals, a)
	return a, nil
}

type fakeFinder struct{}

func (fakeFinder) FindFallbackCandidates(context.Context, []string, map[string]bool) ([]domain.Agent, error) {
	return []domain.Agent{{ID: "mock", Available: true}}, nil
}

func TestScheduler_ParallelDAGAndFallbackApproval(t *testing.T) {
	ctx := context.Background()
	store := &fakeStore{}
	sched := scheduler.New(2, store, nil, fakeFinder{})

	tasks := []domain.Task{
		{ID: "a", ProjectID: "p1", ExecutionID: "e1"},
		{ID: "b", ProjectID: "p1", ExecutionID: "e1"},
		{ID: "c", ProjectID: "p1", ExecutionID: "e1"},
	}
	deps := []domain.TaskDependency{
		{TaskID: "c", DependsOnID: "a"},
		{TaskID: "c", DependsOnID: "b"},
	}

	var active int32
	var maxSeen int32
	var cStartedAfterAB atomic.Bool
	var abDone int32

	err := sched.RunDAG(ctx, tasks, deps, func(_ context.Context, task domain.Task) error {
		cur := atomic.AddInt32(&active, 1)
		for {
			prev := atomic.LoadInt32(&maxSeen)
			if cur <= prev || atomic.CompareAndSwapInt32(&maxSeen, prev, cur) {
				break
			}
		}
		defer atomic.AddInt32(&active, -1)

		switch task.ID {
		case "a", "b":
			time.Sleep(60 * time.Millisecond)
			atomic.AddInt32(&abDone, 1)
		case "c":
			cStartedAfterAB.Store(atomic.LoadInt32(&abDone) == 2)
		}
		return nil
	})
	if err != nil {
		t.Fatalf("RunDAG failed: %v", err)
	}
	if maxSeen < 2 {
		t.Fatalf("expected parallel concurrency of 2, saw %d", maxSeen)
	}
	if !cStartedAfterAB.Load() {
		t.Fatalf("expected dependent task c to run after a and b")
	}

	// Fallback approval gate on ErrAgentUnavailable.
	err = sched.RunDAG(ctx, []domain.Task{{ID: "u", ProjectID: "p1", ExecutionID: "e1", AssignedAgentID: "claude"}}, nil,
		func(context.Context, domain.Task) error { return domain.ErrAgentUnavailable })
	if !errors.Is(err, domain.ErrApprovalRequired) {
		t.Fatalf("expected ErrApprovalRequired, got %v", err)
	}
	if len(store.approvals) != 1 || store.approvals[0].GateType != domain.GateFallbackAgentSwitch {
		t.Fatalf("expected fallback_agent_switch approval, got %+v", store.approvals)
	}
	if store.approvals[0].Payload["suggested_agent"] != "mock" {
		t.Fatalf("expected suggested_agent=mock, got %+v", store.approvals[0].Payload)
	}
}

func TestScheduler_UpstreamFailureDoesNotDeadlock(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Second)
	defer cancel()

	sched := scheduler.New(2, &fakeStore{}, nil, nil)
	tasks := []domain.Task{
		{ID: "parent", ProjectID: "p1", ExecutionID: "e1"},
		{ID: "child", ProjectID: "p1", ExecutionID: "e1"},
		{ID: "grandchild", ProjectID: "p1", ExecutionID: "e1"},
	}
	deps := []domain.TaskDependency{
		{TaskID: "child", DependsOnID: "parent"},
		{TaskID: "grandchild", DependsOnID: "child"},
	}

	wantErr := errors.New("parent failed")
	err := sched.RunDAG(ctx, tasks, deps, func(_ context.Context, task domain.Task) error {
		if task.ID == "parent" {
			return wantErr
		}
		return nil
	})
	if !errors.Is(err, wantErr) {
		t.Fatalf("expected %v without deadlock, got %v", wantErr, err)
	}
}
