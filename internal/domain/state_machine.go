package domain

import "fmt"

// TaskStatus represents the lifecycle state of a Task.
type TaskStatus string

const (
	TaskDraft         TaskStatus = "draft"
	TaskPlanned       TaskStatus = "planned"
	TaskReady         TaskStatus = "ready"
	TaskAssigned      TaskStatus = "assigned"
	TaskRunning       TaskStatus = "running"
	TaskVerifying     TaskStatus = "verifying"
	TaskSucceeded     TaskStatus = "succeeded"
	TaskBlocked       TaskStatus = "blocked"
	TaskNeedsApproval TaskStatus = "needs_approval"
	TaskRetrying      TaskStatus = "retrying"
	TaskInterrupted   TaskStatus = "interrupted"
	TaskFailed        TaskStatus = "failed"
	TaskCancelled     TaskStatus = "cancelled"
)

// RunStatus represents the lifecycle state of a single Run attempt.
type RunStatus string

const (
	RunPending     RunStatus = "pending"
	RunRunning     RunStatus = "running"
	RunVerifying   RunStatus = "verifying"
	RunSucceeded   RunStatus = "succeeded"
	RunFailed      RunStatus = "failed"
	RunInterrupted RunStatus = "interrupted"
	RunCancelled   RunStatus = "cancelled"
)

// ExecutionStatus represents the lifecycle state of a workflow/DAG Execution.
type ExecutionStatus string

const (
	ExecutionPending   ExecutionStatus = "pending"
	ExecutionRunning   ExecutionStatus = "running"
	ExecutionPaused    ExecutionStatus = "paused"
	ExecutionSucceeded ExecutionStatus = "succeeded"
	ExecutionFailed    ExecutionStatus = "failed"
	ExecutionCancelled ExecutionStatus = "cancelled"
)

// ApprovalStatus represents the state of a human approval gate.
type ApprovalStatus string

const (
	ApprovalPending  ApprovalStatus = "pending"
	ApprovalApproved ApprovalStatus = "approved"
	ApprovalRejected ApprovalStatus = "rejected"
	ApprovalExpired  ApprovalStatus = "expired"
)

// ApprovalGateType identifies which mandatory policy gate paused execution.
type ApprovalGateType string

const (
	GateIntegration          ApprovalGateType = "integration"
	GateCapabilityQuarantine ApprovalGateType = "capability_quarantine"
	GateMCPToolAccess        ApprovalGateType = "mcp_tool_access"
	GateFallbackAgentSwitch  ApprovalGateType = "fallback_agent_switch"
	GateDirtyWorkingTree     ApprovalGateType = "dirty_working_tree"
	GateDaemonCrashRecovery  ApprovalGateType = "daemon_crash_recovery"
	GateWorkflowApproval     ApprovalGateType = "workflow_approval"
	GatePlanApproval         ApprovalGateType = "plan_approval"
)

// TrustStatus represents the trust lifecycle of a discovered capability.
type TrustStatus string

const (
	TrustQuarantined TrustStatus = "quarantined"
	TrustTrusted     TrustStatus = "trusted"
	TrustBlocked     TrustStatus = "blocked"
)

// AutonomyMode controls how aggressively V-Flow requests human approvals.
type AutonomyMode string

const (
	AutonomyManual      AutonomyMode = "manual"
	AutonomySupervised  AutonomyMode = "supervised"
	AutonomyAutoLimited AutonomyMode = "auto_limited"
)

var taskTransitions = map[TaskStatus]map[TaskStatus]bool{
	TaskDraft: {
		TaskPlanned: true, TaskReady: true, TaskBlocked: true, TaskNeedsApproval: true, TaskCancelled: true,
	},
	TaskPlanned: {
		TaskReady: true, TaskBlocked: true, TaskNeedsApproval: true, TaskCancelled: true,
	},
	TaskReady: {
		TaskAssigned: true, TaskBlocked: true, TaskNeedsApproval: true, TaskCancelled: true,
	},
	TaskAssigned: {
		TaskRunning: true, TaskBlocked: true, TaskNeedsApproval: true, TaskCancelled: true,
	},
	// Constitution P4: running MUST transition through verifying before succeeded.
	TaskRunning: {
		TaskVerifying: true, TaskRetrying: true, TaskInterrupted: true,
		TaskNeedsApproval: true, TaskFailed: true, TaskCancelled: true,
	},
	TaskVerifying: {
		TaskSucceeded: true, TaskFailed: true, TaskRetrying: true,
		TaskInterrupted: true, TaskNeedsApproval: true, TaskCancelled: true,
	},
	TaskBlocked: {
		TaskReady: true, TaskNeedsApproval: true, TaskCancelled: true,
	},
	TaskNeedsApproval: {
		TaskReady: true, TaskAssigned: true, TaskRunning: true, TaskVerifying: true,
		TaskSucceeded: true, TaskRetrying: true, TaskFailed: true, TaskCancelled: true,
	},
	TaskRetrying: {
		TaskReady: true, TaskAssigned: true, TaskRunning: true, TaskNeedsApproval: true,
		TaskFailed: true, TaskCancelled: true,
	},
	TaskInterrupted: {
		TaskNeedsApproval: true, TaskRetrying: true, TaskCancelled: true, TaskFailed: true,
	},
	TaskSucceeded: {},
	TaskFailed:    {TaskRetrying: true, TaskReady: true},
	TaskCancelled: {},
}

var runTransitions = map[RunStatus]map[RunStatus]bool{
	RunPending:     {RunRunning: true, RunCancelled: true, RunFailed: true},
	RunRunning:     {RunVerifying: true, RunFailed: true, RunInterrupted: true, RunCancelled: true},
	RunVerifying:   {RunSucceeded: true, RunFailed: true, RunInterrupted: true, RunCancelled: true},
	RunInterrupted: {RunCancelled: true, RunFailed: true},
	RunSucceeded:   {},
	RunFailed:      {},
	RunCancelled:   {},
}

var executionTransitions = map[ExecutionStatus]map[ExecutionStatus]bool{
	ExecutionPending:   {ExecutionRunning: true, ExecutionPaused: true, ExecutionCancelled: true, ExecutionFailed: true},
	ExecutionRunning:   {ExecutionPaused: true, ExecutionSucceeded: true, ExecutionFailed: true, ExecutionCancelled: true},
	ExecutionPaused:    {ExecutionRunning: true, ExecutionCancelled: true, ExecutionFailed: true},
	ExecutionSucceeded: {},
	ExecutionFailed:    {},
	ExecutionCancelled: {},
}

// CanTransitionTask validates a Task state transition against the strict domain machine.
func CanTransitionTask(from, to TaskStatus) error {
	allowed, ok := taskTransitions[from]
	if !ok || !allowed[to] {
		return fmt.Errorf("%w: task %s -> %s", ErrInvalidTransition, from, to)
	}
	return nil
}

// TransitionTask validates and applies a state change on task.
func TransitionTask(task *Task, to TaskStatus) error {
	if task == nil {
		return fmt.Errorf("%w: nil task", ErrValidation)
	}
	if err := CanTransitionTask(task.Status, to); err != nil {
		return err
	}
	task.Status = to
	return nil
}

// CanTransitionRun validates a Run state transition.
func CanTransitionRun(from, to RunStatus) error {
	allowed, ok := runTransitions[from]
	if !ok || !allowed[to] {
		return fmt.Errorf("%w: run %s -> %s", ErrInvalidTransition, from, to)
	}
	return nil
}

// CanTransitionExecution validates an Execution state transition.
func CanTransitionExecution(from, to ExecutionStatus) error {
	allowed, ok := executionTransitions[from]
	if !ok || !allowed[to] {
		return fmt.Errorf("%w: execution %s -> %s", ErrInvalidTransition, from, to)
	}
	return nil
}
