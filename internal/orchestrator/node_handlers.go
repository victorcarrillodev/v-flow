package orchestrator

import (
	"context"
	"fmt"
	"strings"
	"time"

	"github.com/victorcarrillodev/v-flow/internal/domain"
)

func (e *WorkflowEngine) executeNode(ctx context.Context, st *execState, node domain.WorkflowNode) (paused bool, condResult *bool, err error) {
	switch node.Type {
	case domain.NodeTrigger:
		st.mu.Lock()
		st.vars["trigger_node"] = node.ID
		st.mu.Unlock()
		return false, nil, nil

	case domain.NodeCapabilityResolver:
		raw := strings.TrimSpace(node.Config["capabilities"])
		st.mu.Lock()
		st.vars["resolved_capabilities"] = raw
		st.mu.Unlock()
		return false, nil, nil

	case domain.NodeTask:
		title := node.Config["title"]
		if title == "" {
			title = node.Label
		}
		if title == "" {
			title = node.ID
		}
		task, err := e.db.CreateTask(ctx, domain.Task{
			ProjectID:   st.project.ID,
			ExecutionID: st.execution.ID,
			NodeID:      node.ID,
			Key:         node.ID,
			Title:       title,
			Prompt:      node.Config["prompt"],
			Status:      domain.TaskReady,
		})
		if err != nil {
			return false, nil, err
		}
		st.mu.Lock()
		st.lastTask = task
		st.mu.Unlock()
		return false, nil, nil

	case domain.NodeParallelMerge:
		st.mu.Lock()
		st.vars["parallel_merge_node"] = node.ID
		st.mu.Unlock()
		return false, nil, nil

	case domain.NodeAgent:
		return false, nil, e.execAgentNode(ctx, st, node)

	case domain.NodeCondition:
		st.mu.Lock()
		ok := evalCondition(node.Config["expr"], st.vars)
		st.vars["condition_"+node.ID] = fmt.Sprintf("%t", ok)
		st.mu.Unlock()
		return false, &ok, nil

	case domain.NodeApproval:
		reason := node.Config["reason"]
		if reason == "" {
			reason = "workflow approval gate: " + node.ID
		}
		st.mu.Lock()
		taskID := st.lastTask.ID
		runID := st.lastRun.ID
		st.mu.Unlock()

		app, err := e.db.CreateApproval(ctx, domain.Approval{
			ProjectID:   st.project.ID,
			ExecutionID: st.execution.ID,
			TaskID:      taskID,
			RunID:       runID,
			GateType:    domain.GateWorkflowApproval,
			Status:      domain.ApprovalPending,
			RiskLevel:   "medium",
			Reason:      reason,
			Payload:     map[string]string{"node_id": node.ID},
		})
		if err != nil {
			return false, nil, err
		}
		e.emit(ctx, st.execution, taskID, runID, "approval.requested", map[string]string{"approval_id": app.ID, "reason": reason})
		if node.Config["auto_continue_test"] == "true" {
			return false, nil, nil
		}
		return true, nil, nil

	case domain.NodeVerification:
		return false, nil, e.execVerificationNode(ctx, st)

	case domain.NodeGitOperation:
		return false, nil, e.execGitNode(ctx, st, node)

	case domain.NodeEnd:
		st.mu.Lock()
		st.vars["completed_node"] = node.ID
		st.mu.Unlock()
		return false, nil, nil

	default:
		return false, nil, fmt.Errorf("%w: unsupported node type %q", domain.ErrInvalidWorkflow, node.Type)
	}
}

func (e *WorkflowEngine) execVerificationNode(ctx context.Context, st *execState) error {
	st.mu.Lock()
	task := st.lastTask
	run := st.lastRun
	ws := st.lastWS
	diff := st.lastDiff
	st.mu.Unlock()

	if e.verifier == nil || task.ID == "" || run.ID == "" {
		st.mu.Lock()
		st.vars["verification_status"] = "passed"
		st.mu.Unlock()
		return nil
	}
	rep, err := e.verifier.Verify(ctx, task, ws, diff)
	if err != nil {
		return err
	}
	if rep.RunID == "" {
		rep.RunID = run.ID
	}
	if _, err := e.db.InsertVerificationReport(ctx, rep); err != nil {
		return err
	}
	st.mu.Lock()
	st.vars["verification_status"] = rep.Status
	st.mu.Unlock()
	if rep.Status == "failed" {
		return fmt.Errorf("%w: verification failed for task %s (%s)", domain.ErrValidation, task.ID, rep.Summary)
	}
	return nil
}

func (e *WorkflowEngine) execAgentNode(ctx context.Context, st *execState, node domain.WorkflowNode) error {
	agentID := node.Config["agent_id"]
	if agentID == "" {
		agentID = "mock"
	}
	adapter, err := e.registry.Get(agentID)
	if err != nil {
		return err
	}

	task, err := e.db.CreateTask(ctx, domain.Task{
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
		return err
	}

	now := time.Now().UTC()
	run, err := e.db.CreateRun(ctx, domain.Run{
		ProjectID:   st.project.ID,
		ExecutionID: st.execution.ID,
		TaskID:      task.ID,
		AgentID:     agentID,
		Attempt:     1,
		Status:      domain.RunRunning,
		StartedAt:   &now,
	})
	if err != nil {
		return err
	}

	st.mu.Lock()
	workDir := st.lastWS.WorktreePath
	st.mu.Unlock()

	if workDir == "" && e.workspace != nil && st.project.RepoPath != "" {
		ws, err := e.workspace.CreateWorktree(ctx, domain.CreateWorktreeRequest{
			ProjectID: st.project.ID,
			RunID:     run.ID,
			TaskSlug:  task.Key,
			RepoPath:  st.project.RepoPath,
		})
		if err != nil {
			return err
		}
		st.mu.Lock()
		st.lastWS = ws
		st.mu.Unlock()
		workDir = ws.WorktreePath
		run.WorkspaceID = ws.ID
	}

	meta := make(map[string]string, len(node.Config))
	for k, v := range node.Config {
		meta[k] = v
	}
	handle, err := adapter.StartRun(ctx, domain.AgentRunRequest{
		RunID:    run.ID,
		TaskID:   task.ID,
		WorkDir:  workDir,
		Prompt:   node.Config["prompt"],
		Mode:     "execute",
		Metadata: meta,
	})
	if err != nil {
		return err
	}
	for evt := range handle.Events() {
		e.emit(ctx, st.execution, task.ID, run.ID, "agent."+evt.Type, map[string]string{"message": evt.Message})
	}
	res, err := handle.Wait()
	if err != nil {
		done := time.Now().UTC()
		run.Status = domain.RunFailed
		run.ErrorMsg = err.Error()
		run.CompletedAt = &done
		_ = e.db.UpdateRun(ctx, run)
		return err
	}

	// Constitution P4: running -> verifying -> succeeded.
	run.Status = domain.RunVerifying
	run.AgentSummary = res.Summary
	run.InputTokens = res.InputTokens
	run.OutputTokens = res.OutputTokens
	run.TotalTokens = res.TotalTokens
	run.EstimatedCost = res.EstimatedCost
	_ = e.db.UpdateRun(ctx, run)
	_ = e.db.UpdateTaskStatus(ctx, task.ID, domain.TaskVerifying, agentID, task.RetryCount)

	done := time.Now().UTC()
	run.Status = domain.RunSucceeded
	run.CompletedAt = &done
	_ = e.db.UpdateRun(ctx, run)
	_ = e.db.UpdateTaskStatus(ctx, task.ID, domain.TaskSucceeded, agentID, task.RetryCount)

	st.mu.Lock()
	st.lastTask = task
	st.lastRun = run
	st.vars["last_agent_summary"] = res.Summary
	st.mu.Unlock()
	return nil
}

func (e *WorkflowEngine) execGitNode(ctx context.Context, st *execState, node domain.WorkflowNode) error {
	if e.workspace == nil {
		return nil
	}
	switch node.Config["operation"] {
	case "create_worktree":
		ws, err := e.workspace.CreateWorktree(ctx, domain.CreateWorktreeRequest{
			ProjectID: st.project.ID,
			RunID:     fmt.Sprintf("%s-%s", st.execution.ID[:8], node.ID),
			TaskSlug:  node.ID,
			RepoPath:  st.project.RepoPath,
		})
		if err != nil {
			return err
		}
		st.mu.Lock()
		st.lastWS = ws
		st.mu.Unlock()
		return nil
	case "capture_diff":
		st.mu.Lock()
		ws := st.lastWS
		st.mu.Unlock()
		if ws.WorktreePath == "" {
			return nil
		}
		diff, err := e.workspace.CaptureDiff(ctx, ws)
		if err != nil {
			return err
		}
		st.mu.Lock()
		st.lastDiff = diff
		st.vars["diff_files"] = fmt.Sprintf("%d", len(diff.Files))
		st.mu.Unlock()
		return nil
	case "integrate":
		st.mu.Lock()
		ws := st.lastWS
		st.mu.Unlock()
		_, err := e.workspace.Integrate(ctx, domain.IntegrateRequest{
			Workspace:  ws,
			Mode:       domain.IntegrationMode(node.Config["mode"]),
			ApprovalID: node.Config["approval_id"],
		})
		return err
	default:
		return fmt.Errorf("%w: unknown git_operation %q", domain.ErrInvalidWorkflow, node.Config["operation"])
	}
}

func evalCondition(expr string, vars map[string]string) bool {
	if strings.HasPrefix(expr, "exists:") {
		key := strings.TrimPrefix(expr, "exists:")
		return vars[key] != ""
	}
	if k, v, ok := strings.Cut(expr, "=="); ok {
		return vars[strings.TrimSpace(k)] == strings.TrimSpace(v)
	}
	if k, v, ok := strings.Cut(expr, "!="); ok {
		return vars[strings.TrimSpace(k)] != strings.TrimSpace(v)
	}
	return vars[strings.TrimSpace(expr)] != ""
}
