package domain_test

import (
	"errors"
	"testing"

	"github.com/victorcarrillodev/v-flow/internal/domain"
)

func TestTaskStateMachine_RequiresVerificationBeforeSucceeded(t *testing.T) {
	task := &domain.Task{ID: "t1", Status: domain.TaskRunning}

	// Constitution P4: running -> succeeded MUST be rejected.
	err := domain.TransitionTask(task, domain.TaskSucceeded)
	if !errors.Is(err, domain.ErrInvalidTransition) {
		t.Fatalf("expected ErrInvalidTransition for running->succeeded, got %v", err)
	}
	if task.Status != domain.TaskRunning {
		t.Fatalf("task status mutated on failed transition: %s", task.Status)
	}

	if err := domain.TransitionTask(task, domain.TaskVerifying); err != nil {
		t.Fatalf("expected running->verifying to succeed, got %v", err)
	}
	if err := domain.TransitionTask(task, domain.TaskSucceeded); err != nil {
		t.Fatalf("expected verifying->succeeded to succeed, got %v", err)
	}
}

func TestTaskStateMachine_ValidLifecycleAndCrashRecovery(t *testing.T) {
	steps := []domain.TaskStatus{
		domain.TaskPlanned,
		domain.TaskReady,
		domain.TaskAssigned,
		domain.TaskRunning,
		domain.TaskInterrupted,
		domain.TaskNeedsApproval,
		domain.TaskRetrying,
		domain.TaskRunning,
		domain.TaskVerifying,
		domain.TaskSucceeded,
	}
	task := &domain.Task{ID: "t2", Status: domain.TaskDraft}
	for _, next := range steps {
		if err := domain.TransitionTask(task, next); err != nil {
			t.Fatalf("unexpected error transitioning %s -> %s: %v", task.Status, next, err)
		}
	}

	// Terminal state cannot transition.
	if err := domain.TransitionTask(task, domain.TaskRunning); !errors.Is(err, domain.ErrInvalidTransition) {
		t.Fatalf("expected terminal succeeded->running to fail, got %v", err)
	}
}

func TestRunAndExecutionTransitions(t *testing.T) {
	if err := domain.CanTransitionRun(domain.RunRunning, domain.RunSucceeded); !errors.Is(err, domain.ErrInvalidTransition) {
		t.Fatalf("expected run running->succeeded to fail, got %v", err)
	}
	if err := domain.CanTransitionRun(domain.RunRunning, domain.RunVerifying); err != nil {
		t.Fatalf("expected run running->verifying to succeed, got %v", err)
	}
	if err := domain.CanTransitionRun(domain.RunVerifying, domain.RunSucceeded); err != nil {
		t.Fatalf("expected run verifying->succeeded to succeed, got %v", err)
	}
	if err := domain.CanTransitionRun(domain.RunRunning, domain.RunInterrupted); err != nil {
		t.Fatalf("expected run running->interrupted to succeed, got %v", err)
	}

	if err := domain.CanTransitionExecution(domain.ExecutionPending, domain.ExecutionRunning); err != nil {
		t.Fatalf("expected pending->running, got %v", err)
	}
	if err := domain.CanTransitionExecution(domain.ExecutionRunning, domain.ExecutionPaused); err != nil {
		t.Fatalf("expected running->paused, got %v", err)
	}
	if err := domain.CanTransitionExecution(domain.ExecutionSucceeded, domain.ExecutionRunning); !errors.Is(err, domain.ErrInvalidTransition) {
		t.Fatalf("expected succeeded->running to fail, got %v", err)
	}
	if err := domain.CanTransitionTask(domain.TaskNeedsApproval, domain.TaskSucceeded); !errors.Is(err, domain.ErrInvalidTransition) {
		t.Fatalf("expected needs_approval->succeeded without verification to fail, got %v", err)
	}
}
