package orchestrator

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/victorcarrillodev/v-flow/internal/domain"
)

func (e *WorkflowEngine) execAgentNode(ctx context.Context, st *execState, node domain.WorkflowNode) (bool, error) {
	agentID := node.Config["agent_id"]
	if agentID == "" {
		agentID = "mock"
	}
	adapter, err := e.registry.Get(agentID)
	if err != nil {
		return false, err
	}

	st.mu.Lock()
	retryTaskID := st.vars["retry_task_id_"+node.ID]
	retryRunID := st.vars["retry_run_id_"+node.ID]
	allowDirty := st.vars["allow_dirty_"+node.ID] == "true"
	delete(st.vars, "retry_task_id_"+node.ID)
	delete(st.vars, "retry_run_id_"+node.ID)
	st.mu.Unlock()

	var task domain.Task
	if retryTaskID != "" {
		if existingTask, tErr := e.db.GetTask(ctx, retryTaskID); tErr == nil {
			task = existingTask
			_ = e.db.UpdateTaskStatus(ctx, task.ID, domain.TaskRunning, agentID, task.RetryCount)
		}
	}
	if task.ID == "" {
		task, err = e.db.CreateTask(ctx, domain.Task{
			ProjectID:       st.project.ID,
			ExecutionID:     st.execution.ID,
			NodeID:          node.ID,
			Key:             node.ID,
			Title:           node.Label,
			Prompt:          node.Config["prompt"],
			AssignedAgentID: agentID,
			Status:          domain.TaskRunning,
		})
		if err != nil {
			return false, err
		}
	}

	now := time.Now().UTC()
	var run domain.Run
	if retryRunID != "" {
		if existingRun, rErr := e.db.GetRun(ctx, retryRunID); rErr == nil {
			run = existingRun
			run.Status = domain.RunRunning
			run.ErrorMsg = ""
			run.StartedAt = &now
			_ = e.db.UpdateRun(ctx, run)
		}
	}
	if run.ID == "" {
		run, err = e.db.CreateRun(ctx, domain.Run{
			ProjectID:   st.project.ID,
			ExecutionID: st.execution.ID,
			TaskID:      task.ID,
			AgentID:     agentID,
			Attempt:     1,
			Status:      domain.RunRunning,
			StartedAt:   &now,
		})
		if err != nil {
			return false, err
		}
	}

	runCtx, cancel := context.WithCancel(ctx)
	if e.regRunCxl != nil {
		e.regRunCxl(run.ID, cancel)
	}
	defer func() {
		cancel()
		if e.unregRunCxl != nil {
			e.unregRunCxl(run.ID)
		}
	}()

	// Always provision a dedicated worktree per Run for strict parallel isolation.
	var ws domain.Workspace
	workDir := ""
	if e.workspace != nil && st.project.RepoPath != "" {
		ws, err = e.workspace.CreateWorktree(runCtx, domain.CreateWorktreeRequest{
			ProjectID:          st.project.ID,
			RunID:              run.ID,
			TaskSlug:           task.Key,
			RepoPath:           st.project.RepoPath,
			AllowDirtyFromHead: allowDirty,
		})
		if err != nil {
			if errors.Is(err, domain.ErrDirtyWorkingTree) {
				run.Status = domain.RunPending
				_ = e.db.UpdateRun(ctx, run)
				app, appErr := e.db.CreateApproval(ctx, domain.Approval{
					ProjectID:   st.project.ID,
					ExecutionID: st.execution.ID,
					TaskID:      task.ID,
					RunID:       run.ID,
					GateType:    domain.GateDirtyWorkingTree,
					Status:      domain.ApprovalPending,
					RiskLevel:   "high",
					Reason:      "repository working tree is dirty; explicit human decision required",
					Payload: map[string]string{
						"node_id":         node.ID,
						"task_id":         task.ID,
						"run_id":          run.ID,
						"error":           err.Error(),
						"allowed_actions": "allow_dirty_from_head,cancel",
					},
				})
				if appErr == nil {
					st.mu.Lock()
					st.pausedApprovalID = app.ID
					st.vars["pause_mode"] = "retry_node"
					st.vars["retry_task_id_"+node.ID] = task.ID
					st.vars["retry_run_id_"+node.ID] = run.ID
					st.mu.Unlock()
					_ = e.db.UpdateTaskStatus(ctx, task.ID, domain.TaskNeedsApproval, agentID, task.RetryCount)
					e.emit(ctx, st.execution, task.ID, run.ID, "approval.requested", map[string]string{"approval_id": app.ID, "gate_type": string(domain.GateDirtyWorkingTree)})
					return true, nil
				}
			}
			return false, err
		}
		workDir = ws.WorktreePath
		run.WorkspaceID = ws.ID
		// Persist workspace_id immediately before running agent so crash recovery sees it.
		_ = e.db.UpdateRun(ctx, run)
	}

	// Resolve secret references configured for this agent (env:// / libsecret://).
	extraEnv := e.resolveAgentEnv(ctx, agentID)
	meta := make(map[string]string, len(node.Config))
	for k, v := range node.Config {
		meta[k] = v
	}
	handle, err := adapter.StartRun(runCtx, domain.AgentRunRequest{
		RunID:    run.ID,
		TaskID:   task.ID,
		WorkDir:  workDir,
		Prompt:   node.Config["prompt"],
		Mode:     "execute",
		ExtraEnv: extraEnv,
		Metadata: meta,
	})
	if err != nil {
		return false, err
	}
	for evt := range handle.Events() {
		msg := evt.Message
		if e.redactor != nil {
			msg = e.redactor.Redact(msg)
		}
		e.emit(runCtx, st.execution, task.ID, run.ID, "agent."+evt.Type, map[string]string{"message": msg})
	}
	res, err := handle.Wait()
	if err != nil {
		bgCtx, bgCancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer bgCancel()
		done := time.Now().UTC()
		errMsg := err.Error()
		if e.redactor != nil {
			errMsg = e.redactor.Redact(errMsg)
		}
		run.Status = domain.RunFailed
		taskStatus := domain.TaskFailed
		if errors.Is(err, context.Canceled) {
			run.Status = domain.RunCancelled
			taskStatus = domain.TaskCancelled
		}
		run.ErrorMsg = errMsg
		run.CompletedAt = &done
		_ = e.db.UpdateRun(bgCtx, run)
		_ = e.db.UpdateTaskStatus(bgCtx, task.ID, taskStatus, agentID, task.RetryCount)
		return false, err
	}

	summary := res.Summary
	if e.redactor != nil {
		summary = e.redactor.Redact(summary)
	}
	var diff domain.DiffReport
	if e.workspace != nil && ws.WorktreePath != "" {
		if captured, cErr := e.workspace.CaptureDiff(runCtx, ws); cErr == nil {
			diff = captured
			if diff.ArtifactSHA != "" {
				run.DiffArtifactSHA = diff.ArtifactSHA
			}
		}
	}
	if err := runCtx.Err(); err != nil {
		return false, err
	}
	// Constitution P4: stay in verifying until VerificationEngine completes.
	run.Status = domain.RunVerifying
	run.AgentSummary = summary
	run.InputTokens = res.InputTokens
	run.OutputTokens = res.OutputTokens
	run.TotalTokens = res.TotalTokens
	run.EstimatedCost = res.EstimatedCost
	_ = e.db.UpdateRun(ctx, run)
	_ = e.db.UpdateTaskStatus(ctx, task.ID, domain.TaskVerifying, agentID, task.RetryCount)

	st.mu.Lock()
	st.lastTask = task
	st.lastRun = run
	if ws.WorktreePath != "" {
		st.lastWS = ws
	}
	if diff.WorktreePath != "" {
		st.lastDiff = diff
	}
	st.nodeRuns[node.ID] = run.ID
	st.vars["last_run_id"] = run.ID
	st.vars["last_agent_summary"] = summary
	hasVerifyNode := st.hasVerifyNode
	st.mu.Unlock()

	if !hasVerifyNode {
		if e.verifier != nil {
			rep, vErr := e.verifier.Verify(runCtx, task, ws, diff)
			if vErr != nil {
				return false, vErr
			}
			if rep.RunID == "" {
				rep.RunID = run.ID
			}
			_, _ = e.db.InsertVerificationReport(ctx, rep)
			e.emit(ctx, st.execution, task.ID, run.ID, "verification.completed", map[string]string{"status": rep.Status, "summary": rep.Summary})
			done := time.Now().UTC()
			if rep.Status == "failed" {
				run.Status = domain.RunFailed
				run.ErrorMsg = rep.Summary
				run.CompletedAt = &done
				_ = e.db.UpdateRun(ctx, run)
				_ = e.db.UpdateTaskStatus(ctx, task.ID, domain.TaskFailed, agentID, task.RetryCount)
				return false, fmt.Errorf("%w: verification failed (%s)", domain.ErrValidation, rep.Summary)
			}
		}
		if err := runCtx.Err(); err != nil {
			return false, err
		}
		done := time.Now().UTC()
		run.Status = domain.RunSucceeded
		run.CompletedAt = &done
		_ = e.db.UpdateRun(ctx, run)
		_ = e.db.UpdateTaskStatus(ctx, task.ID, domain.TaskSucceeded, agentID, task.RetryCount)
	}
	return false, nil
}

func (e *WorkflowEngine) resolveAgentEnv(ctx context.Context, agentID string) map[string]string {
	if e.secrets == nil || e.registry == nil {
		return nil
	}
	cfg := e.registry.GetStoredConfig(ctx, agentID)
	if len(cfg) == 0 {
		return nil
	}
	env := make(map[string]string)
	for k, ref := range cfg {
		if !strings.HasPrefix(k, "env:") || ref == "" {
			continue
		}
		envName := strings.TrimPrefix(k, "env:")
		val, err := e.secrets.Resolve(ctx, ref)
		if err == nil && val != "" {
			if reg, ok := e.redactor.(interface{ Register(string) }); ok {
				reg.Register(val)
			}
			env[envName] = val
		}
	}
	return env
}
