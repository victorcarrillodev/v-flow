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
		return false, nil, e.execCapabilityResolverNode(ctx, st, node)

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
		paused, err := e.execAgentNode(ctx, st, node)
		return paused, nil, err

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
		st.mu.Lock()
		st.pausedApprovalID = app.ID
		st.mu.Unlock()
		e.emit(ctx, st.execution, taskID, runID, "approval.requested", map[string]string{"approval_id": app.ID, "reason": reason})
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

func (e *WorkflowEngine) execCapabilityResolverNode(ctx context.Context, st *execState, node domain.WorkflowNode) error {
	raw := strings.TrimSpace(node.Config["capabilities"])
	if raw != "" && e.db != nil {
		caps, err := e.db.ListCapabilities(ctx, st.project.ID)
		if err != nil {
			return fmt.Errorf("list capabilities: %w", err)
		}
		if allCaps, gErr := e.db.ListCapabilities(ctx, ""); gErr == nil {
			for _, c := range allCaps {
				if c.ProjectID == "" {
					caps = append(caps, c)
				}
			}
		}
		byName := make(map[string][]domain.Capability, len(caps))
		for _, c := range caps {
			byName[c.Name] = append(byName[c.Name], c)
		}
		for _, req := range strings.Split(raw, ",") {
			name := strings.TrimSpace(req)
			if name == "" {
				continue
			}
			for _, c := range byName[name] {
				if c.TrustStatus != domain.TrustTrusted {
					return fmt.Errorf("%w: capability %q is %s and cannot be used without approval", domain.ErrQuarantined, name, c.TrustStatus)
				}
			}
		}
	}
	st.mu.Lock()
	st.vars["resolved_capabilities"] = raw
	st.mu.Unlock()
	return nil
}

func (e *WorkflowEngine) execVerificationNode(ctx context.Context, st *execState) error {
	st.mu.Lock()
	task := st.lastTask
	run := st.lastRun
	ws := st.lastWS
	diff := st.lastDiff
	st.mu.Unlock()

	if e.verifier == nil || run.ID == "" {
		st.mu.Lock()
		st.vars["verification_status"] = "passed"
		st.mu.Unlock()
		return nil
	}
	if run.TaskID != "" && task.ID != run.TaskID {
		if t, tErr := e.db.GetTask(ctx, run.TaskID); tErr == nil {
			task = t
		}
	}
	if task.ID == "" {
		st.mu.Lock()
		st.vars["verification_status"] = "passed"
		st.mu.Unlock()
		return nil
	}
	if diff.WorktreePath == "" && ws.WorktreePath != "" && e.workspace != nil {
		if captured, cErr := e.workspace.CaptureDiff(ctx, ws); cErr == nil {
			diff = captured
			if diff.ArtifactSHA != "" && run.DiffArtifactSHA != diff.ArtifactSHA {
				run.DiffArtifactSHA = diff.ArtifactSHA
				_ = e.db.UpdateRun(ctx, run)
			}
		}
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
	e.emit(ctx, st.execution, task.ID, run.ID, "verification.completed", map[string]string{"status": rep.Status, "summary": rep.Summary})

	done := time.Now().UTC()
	if rep.Status == "failed" {
		run.Status = domain.RunFailed
		run.ErrorMsg = rep.Summary
		run.CompletedAt = &done
		_ = e.db.UpdateRun(ctx, run)
		_ = e.db.UpdateTaskStatus(ctx, task.ID, domain.TaskFailed, run.AgentID, task.RetryCount)
		return fmt.Errorf("%w: verification failed for task %s (%s)", domain.ErrValidation, task.ID, rep.Summary)
	}
	run.Status = domain.RunSucceeded
	run.CompletedAt = &done
	_ = e.db.UpdateRun(ctx, run)
	_ = e.db.UpdateTaskStatus(ctx, task.ID, domain.TaskSucceeded, run.AgentID, task.RetryCount)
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
			RunID:     fmt.Sprintf("%s-%s", shortID(st.execution.ID, 8), node.ID),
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
		lastRun := st.lastRun
		st.mu.Unlock()
		if ws.WorktreePath == "" {
			return nil
		}
		diff, err := e.workspace.CaptureDiff(ctx, ws)
		if err != nil {
			return err
		}
		if diff.ArtifactSHA != "" && lastRun.ID != "" && lastRun.DiffArtifactSHA != diff.ArtifactSHA {
			lastRun.DiffArtifactSHA = diff.ArtifactSHA
			_ = e.db.UpdateRun(ctx, lastRun)
		}
		st.mu.Lock()
		st.lastDiff = diff
		if lastRun.ID != "" {
			st.lastRun = lastRun
		}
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

func shortID(id string, n int) string {
	if len(id) <= n {
		return id
	}
	return id[:n]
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
