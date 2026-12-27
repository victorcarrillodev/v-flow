package orchestrator

import (
	"context"
	"errors"
	"fmt"
	"time"

	"github.com/victorcarrillodev/v-flow/internal/domain"
)

// StartTask launches a single Task in an isolated worktree bound to the daemon context.
func (c *Controller) StartTask(taskID, agentOverride string, allowDirty bool) (domain.Run, error) {
	task, err := c.db.GetTask(c.daemonCtx, taskID)
	if err != nil {
		return domain.Run{}, err
	}
	proj, err := c.db.GetProject(c.daemonCtx, task.ProjectID)
	if err != nil {
		return domain.Run{}, err
	}

	agentID := agentOverride
	if agentID == "" {
		agentID = task.AssignedAgentID
	}
	if agentID == "" {
		agentID = "mock"
	}
	if _, err := c.engine.registry.Get(agentID); err != nil {
		return domain.Run{}, err
	}

	existingRuns, _ := c.db.ListRuns(c.daemonCtx, task.ID, "")
	attempt := len(existingRuns) + 1
	now := time.Now().UTC()

	run, err := c.db.CreateRun(c.daemonCtx, domain.Run{
		ProjectID:   proj.ID,
		ExecutionID: task.ExecutionID,
		TaskID:      task.ID,
		AgentID:     agentID,
		Attempt:     attempt,
		Status:      domain.RunRunning,
		StartedAt:   &now,
	})
	if err != nil {
		return domain.Run{}, err
	}

	_ = c.db.UpdateTaskStatus(c.daemonCtx, task.ID, domain.TaskRunning, agentID, task.RetryCount)
	c.launchTaskRun(proj, task, run, allowDirty)
	return run, nil
}

// ResumeTaskRun resumes a standalone task run paused on GateDirtyWorkingTree.
func (c *Controller) ResumeTaskRun(taskID, runID string) error {
	c.mu.Lock()
	if _, active := c.runCancel[runID]; active {
		c.mu.Unlock()
		return fmt.Errorf("%w: run %s is already active", domain.ErrConflict, runID)
	}
	c.mu.Unlock()

	task, err := c.db.GetTask(c.daemonCtx, taskID)
	if err != nil {
		return err
	}
	proj, err := c.db.GetProject(c.daemonCtx, task.ProjectID)
	if err != nil {
		return err
	}
	run, err := c.db.GetRun(c.daemonCtx, runID)
	if err != nil {
		return err
	}
	if run.Status != domain.RunPending {
		return fmt.Errorf("%w: run %s status is %s, expected pending", domain.ErrConflict, runID, run.Status)
	}

	now := time.Now().UTC()
	run.Status = domain.RunRunning
	run.ErrorMsg = ""
	run.StartedAt = &now
	if err := c.db.UpdateRun(c.daemonCtx, run); err != nil {
		return err
	}
	_ = c.db.UpdateTaskStatus(c.daemonCtx, task.ID, domain.TaskRunning, run.AgentID, task.RetryCount)
	c.launchTaskRun(proj, task, run, true)
	return nil
}

func (c *Controller) launchTaskRun(proj domain.Project, task domain.Task, run domain.Run, allowDirty bool) {
	runCtx, cancel := context.WithCancel(c.daemonCtx)
	c.registerRunCancel(run.ID, cancel)

	c.wg.Add(1)
	go func() {
		defer c.wg.Done()
		defer func() {
			cancel()
			c.unregisterRunCancel(run.ID)
		}()
		c.executeSingleTaskRun(runCtx, proj, task, run, allowDirty)
	}()
}

func (c *Controller) executeSingleTaskRun(ctx context.Context, proj domain.Project, task domain.Task, run domain.Run, allowDirty bool) {
	ex := domain.Execution{ID: task.ExecutionID, ProjectID: proj.ID}
	c.engine.emit(ctx, ex, task.ID, run.ID, "run.started", map[string]string{"agent_id": run.AgentID})

	adapter, err := c.engine.registry.Get(run.AgentID)
	if err != nil {
		c.failTaskRun(task, run, err)
		return
	}

	var ws domain.Workspace
	workDir := ""
	if c.engine.workspace != nil && proj.RepoPath != "" {
		ws, err = c.engine.workspace.CreateWorktree(ctx, domain.CreateWorktreeRequest{
			ProjectID:          proj.ID,
			RunID:              run.ID,
			TaskSlug:           task.Key,
			RepoPath:           proj.RepoPath,
			AllowDirtyFromHead: allowDirty,
		})
		if err != nil {
			if errors.Is(err, domain.ErrDirtyWorkingTree) {
				run.Status = domain.RunPending
				_ = c.db.UpdateRun(ctx, run)
				app, appErr := c.db.CreateApproval(ctx, domain.Approval{
					ProjectID:   proj.ID,
					ExecutionID: task.ExecutionID,
					TaskID:      task.ID,
					RunID:       run.ID,
					GateType:    domain.GateDirtyWorkingTree,
					Status:      domain.ApprovalPending,
					RiskLevel:   "high",
					Reason:      "repository working tree is dirty; explicit human decision required",
					Payload: map[string]string{
						"task_run":        "true",
						"task_id":         task.ID,
						"run_id":          run.ID,
						"error":           err.Error(),
						"allowed_actions": "allow_dirty_from_head,cancel",
					},
				})
				if appErr == nil {
					_ = c.db.UpdateTaskStatus(ctx, task.ID, domain.TaskNeedsApproval, run.AgentID, task.RetryCount)
					c.engine.emit(ctx, ex, task.ID, run.ID, "approval.requested", map[string]string{"approval_id": app.ID, "gate_type": string(domain.GateDirtyWorkingTree)})
					return
				}
			}
			c.failTaskRun(task, run, err)
			return
		}
		workDir = ws.WorktreePath
		run.WorkspaceID = ws.ID
		_ = c.db.UpdateRun(ctx, run)
	}

	extraEnv := c.engine.resolveAgentEnv(ctx, run.AgentID)
	prompt := task.Prompt
	if prompt == "" {
		prompt = task.Title
	}
	handle, err := adapter.StartRun(ctx, domain.AgentRunRequest{
		RunID:          run.ID,
		TaskID:         task.ID,
		WorkDir:        workDir,
		Prompt:         prompt,
		Mode:           "execute",
		ExtraEnv:       extraEnv,
		TimeoutSeconds: task.TimeoutSeconds,
	})
	if err != nil {
		c.failTaskRun(task, run, err)
		return
	}

	for evt := range handle.Events() {
		msg := evt.Message
		if c.engine.redactor != nil {
			msg = c.engine.redactor.Redact(msg)
		}
		c.engine.emit(ctx, ex, task.ID, run.ID, "agent."+evt.Type, map[string]string{"message": msg})
	}
	res, err := handle.Wait()
	if err != nil {
		c.failTaskRun(task, run, err)
		return
	}

	summary := res.Summary
	if c.engine.redactor != nil {
		summary = c.engine.redactor.Redact(summary)
	}
	var diff domain.DiffReport
	if c.engine.workspace != nil && ws.WorktreePath != "" {
		if captured, cErr := c.engine.workspace.CaptureDiff(ctx, ws); cErr == nil {
			diff = captured
			if diff.ArtifactSHA != "" {
				run.DiffArtifactSHA = diff.ArtifactSHA
			}
		}
	}

	run.Status = domain.RunVerifying
	run.AgentSummary = summary
	run.InputTokens = res.InputTokens
	run.OutputTokens = res.OutputTokens
	run.TotalTokens = res.TotalTokens
	run.EstimatedCost = res.EstimatedCost
	_ = c.db.UpdateRun(ctx, run)
	_ = c.db.UpdateTaskStatus(ctx, task.ID, domain.TaskVerifying, run.AgentID, task.RetryCount)

	if c.engine.verifier != nil {
		rep, vErr := c.engine.verifier.Verify(ctx, task, ws, diff)
		if vErr != nil {
			c.failTaskRun(task, run, vErr)
			return
		}
		if rep.RunID == "" {
			rep.RunID = run.ID
		}
		_, _ = c.db.InsertVerificationReport(ctx, rep)
		c.engine.emit(ctx, ex, task.ID, run.ID, "verification.completed", map[string]string{"status": rep.Status, "summary": rep.Summary})
		if rep.Status == "failed" {
			c.failTaskRun(task, run, fmt.Errorf("%w: verification failed (%s)", domain.ErrValidation, rep.Summary))
			return
		}
	}

	done := time.Now().UTC()
	run.Status = domain.RunSucceeded
	run.CompletedAt = &done
	_ = c.db.UpdateRun(ctx, run)
	_ = c.db.UpdateTaskStatus(ctx, task.ID, domain.TaskSucceeded, run.AgentID, task.RetryCount)
	c.engine.emit(ctx, ex, task.ID, run.ID, "run.completed", map[string]string{"status": "succeeded"})
}

func (c *Controller) failTaskRun(task domain.Task, run domain.Run, cause error) {
	bgCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	done := time.Now().UTC()
	errMsg := cause.Error()
	if c.engine.redactor != nil {
		errMsg = c.engine.redactor.Redact(errMsg)
	}
	run.Status = domain.RunFailed
	taskStatus := domain.TaskFailed
	evtType := "run.failed"
	if errors.Is(cause, context.Canceled) {
		run.Status = domain.RunCancelled
		taskStatus = domain.TaskCancelled
		evtType = "run.cancelled"
		if current, gErr := c.db.GetRun(bgCtx, run.ID); gErr == nil && current.Status == domain.RunCancelled && current.ErrorMsg != "" {
			errMsg = current.ErrorMsg
		}
	}
	run.ErrorMsg = errMsg
	run.CompletedAt = &done
	_ = c.db.UpdateRun(bgCtx, run)
	_ = c.db.UpdateTaskStatus(bgCtx, task.ID, taskStatus, run.AgentID, task.RetryCount)
	c.engine.emit(bgCtx, domain.Execution{ID: task.ExecutionID, ProjectID: task.ProjectID}, task.ID, run.ID, evtType, map[string]string{"error": errMsg})
}
