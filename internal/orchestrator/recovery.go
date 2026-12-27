package orchestrator

import (
	"context"
	"fmt"
	"os"
	"time"

	"github.com/victorcarrillodev/v-flow/internal/domain"
	"github.com/victorcarrillodev/v-flow/internal/storage"
)

// RecoveryService reconciles orphaned runs after an unexpected daemon restart (ADR-006).
type RecoveryService struct {
	db        *storage.DB
	bus       domain.EventBus
	workspace domain.WorkspaceManager
}

// NewRecoveryService constructs a crash recovery reconciler.
func NewRecoveryService(db *storage.DB, bus domain.EventBus, workspace domain.WorkspaceManager) *RecoveryService {
	return &RecoveryService{db: db, bus: bus, workspace: workspace}
}

// RecoverInterruptedRuns marks every orphaned running/verifying Run as interrupted,
// transitions its Task to needs_approval, preserves the worktree and partial diff,
// writes an immutable audit log entry, and emits durable approval events.
func (r *RecoveryService) RecoverInterruptedRuns(ctx context.Context) (int, error) {
	orphans, err := r.db.ListRunsByStatuses(ctx, []domain.RunStatus{domain.RunRunning, domain.RunVerifying})
	if err != nil {
		return 0, fmt.Errorf("list orphaned runs: %w", err)
	}

	recovered := 0
	now := time.Now().UTC()

	for _, run := range orphans {
		run.Status = domain.RunInterrupted
		run.ErrorMsg = "daemon restarted while run was active"
		run.CompletedAt = &now
		if err := r.db.UpdateRun(ctx, run); err != nil {
			return recovered, fmt.Errorf("mark run %s interrupted: %w", run.ID, err)
		}

		task, taskErr := r.db.GetTask(ctx, run.TaskID)
		if taskErr == nil {
			_ = r.db.UpdateTaskStatus(ctx, task.ID, domain.TaskNeedsApproval, task.AssignedAgentID, task.RetryCount)
		}
		if run.ExecutionID != "" {
			if ex, exErr := r.db.GetExecution(ctx, run.ExecutionID); exErr == nil && ex.Status == domain.ExecutionRunning {
				_ = r.db.UpdateExecutionStatus(ctx, ex.ID, domain.ExecutionFailed, "daemon restarted while execution was active", ex.StartedAt, &now)
			}
		}

		payload := map[string]string{
			"run_id":          run.ID,
			"task_id":         run.TaskID,
			"allowed_actions": "retry,inspect_and_integrate,discard",
		}
		if ws, err := r.db.GetWorkspaceByRun(ctx, run.ID); err == nil {
			payload["workspace_path"] = ws.WorktreePath
			payload["branch_name"] = ws.BranchName
			if r.workspace != nil {
				if _, statErr := os.Stat(ws.WorktreePath); statErr == nil {
					if diff, diffErr := r.workspace.CaptureDiff(ctx, ws); diffErr == nil {
						payload["partial_files_changed"] = fmt.Sprintf("%d", len(diff.Files))
						payload["partial_artifact_sha"] = diff.ArtifactSHA
					}
				}
			}
		}

		app, err := r.db.CreateApproval(ctx, domain.Approval{
			ProjectID:   run.ProjectID,
			ExecutionID: run.ExecutionID,
			TaskID:      run.TaskID,
			RunID:       run.ID,
			GateType:    domain.GateDaemonCrashRecovery,
			Status:      domain.ApprovalPending,
			RiskLevel:   "high",
			Reason:      "daemon_crash_recovery: worktree and partial diff preserved for human decision",
			Payload:     payload,
		})
		if err != nil {
			return recovered, fmt.Errorf("create crash recovery approval for run %s: %w", run.ID, err)
		}

		_, _ = r.db.InsertAuditLog(ctx, domain.AuditLog{
			ProjectID:      run.ProjectID,
			Actor:          "system:daemon_recovery",
			Resource:       "run:" + run.ID,
			Action:         "crash_recovery",
			PolicyDecision: "needs_approval",
			ApprovalID:     app.ID,
			Result:         "interrupted_preserved",
			Detail:         "preserved worktree and partial diff",
		})

		if r.bus != nil {
			_, _ = r.bus.Publish(ctx, domain.Event{
				ProjectID:   run.ProjectID,
				ExecutionID: run.ExecutionID,
				TaskID:      run.TaskID,
				RunID:       run.ID,
				Actor:       "system:daemon_recovery",
				Type:        "run.interrupted",
				Payload:     payload,
			})
			_, _ = r.bus.Publish(ctx, domain.Event{
				ProjectID:   run.ProjectID,
				ExecutionID: run.ExecutionID,
				TaskID:      run.TaskID,
				RunID:       run.ID,
				Actor:       "system:daemon_recovery",
				Type:        "approval.requested",
				Payload:     map[string]string{"approval_id": app.ID, "gate_type": string(domain.GateDaemonCrashRecovery)},
			})
		}

		recovered++
	}

	return recovered, nil
}

// ApplyInterruptedRunResolution executes the side effects of an already-decided
// crash-recovery approval without overwriting the approval row itself.
func (r *RecoveryService) ApplyInterruptedRunResolution(ctx context.Context, app domain.Approval, action, actor string) error {
	if app.GateType != domain.GateDaemonCrashRecovery {
		return fmt.Errorf("%w: approval %s is %s, not daemon_crash_recovery", domain.ErrValidation, app.ID, app.GateType)
	}
	if actor == "" {
		actor = "user:local"
	}

	var status domain.ApprovalStatus
	var auditResult string

	switch action {
	case "retry":
		status = domain.ApprovalApproved
		auditResult = "queued_retry"
		if app.TaskID != "" {
			task, err := r.db.GetTask(ctx, app.TaskID)
			if err != nil {
				return err
			}
			if err := r.db.UpdateTaskStatus(ctx, task.ID, domain.TaskReady, task.AssignedAgentID, task.RetryCount+1); err != nil {
				return err
			}
		}

	case "inspect_and_integrate":
		status = domain.ApprovalApproved
		auditResult = "preserved_for_integration"

	case "discard":
		status = domain.ApprovalRejected
		auditResult = "discarded"
		if app.RunID != "" && r.workspace != nil {
			if ws, err := r.db.GetWorkspaceByRun(ctx, app.RunID); err == nil {
				if err := r.workspace.CleanupWorktree(ctx, ws); err != nil {
					return err
				}
			}
		}
		if app.TaskID != "" {
			task, err := r.db.GetTask(ctx, app.TaskID)
			if err != nil {
				return err
			}
			if err := r.db.UpdateTaskStatus(ctx, task.ID, domain.TaskCancelled, task.AssignedAgentID, task.RetryCount); err != nil {
				return err
			}
		}

	default:
		return fmt.Errorf("%w: unsupported recovery action %q", domain.ErrValidation, action)
	}

	_, _ = r.db.InsertAuditLog(ctx, domain.AuditLog{
		ProjectID:      app.ProjectID,
		Actor:          actor,
		Resource:       "run:" + app.RunID,
		Action:         "crash_recovery_" + action,
		PolicyDecision: string(status),
		ApprovalID:     app.ID,
		Result:         auditResult,
	})
	return nil
}

// ResolveInterruptedRun applies an explicit human decision to a pending crash-recovery approval.
// Supported actions: "retry", "inspect_and_integrate", "discard".
func (r *RecoveryService) ResolveInterruptedRun(ctx context.Context, approvalID, action, actor string) error {
	if actor == "" {
		actor = "user:local"
	}
	var status domain.ApprovalStatus
	switch action {
	case "retry", "inspect_and_integrate":
		status = domain.ApprovalApproved
	case "discard":
		status = domain.ApprovalRejected
	default:
		return fmt.Errorf("%w: unsupported recovery action %q", domain.ErrValidation, action)
	}
	decided, err := r.db.DecidePendingApproval(ctx, approvalID, status, actor, "resolved crash recovery: "+action, action)
	if err != nil {
		return err
	}
	return r.ApplyInterruptedRunResolution(ctx, decided, action, actor)
}
