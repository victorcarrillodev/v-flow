package orchestrator

import (
	"context"
	"errors"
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
		if err == nil {
			byName := make(map[string]domain.Capability, len(caps))
			for _, c := range caps {
				byName[c.Name] = c
			}
			for _, req := range strings.Split(raw, ",") {
				name := strings.TrimSpace(req)
				if name == "" {
					continue
				}
				if c, ok := byName[name]; ok && c.TrustStatus != domain.TrustTrusted {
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

func (e *WorkflowEngine) execAgentNode(ctx context.Context, st *execState, node domain.WorkflowNode) (bool, error) {
	agentID := node.Config["agent_id"]
	if agentID == "" {
		agentID = "mock"
	}
	adapter, err := e.registry.Get(agentID)
	if err != nil {
		return false, err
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
		return false, err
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
		return false, err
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
			ProjectID: st.project.ID,
			RunID:     run.ID,
			TaskSlug:  task.Key,
			RepoPath:  st.project.RepoPath,
		})
		if err != nil {
			if errors.Is(err, domain.ErrDirtyWorkingTree) {
				app, appErr := e.db.CreateApproval(ctx, domain.Approval{
					ProjectID:   st.project.ID,
					ExecutionID: st.execution.ID,
					TaskID:      task.ID,
					RunID:       run.ID,
					GateType:    domain.GateDirtyWorkingTree,
					Status:      domain.ApprovalPending,
					RiskLevel:   "high",
					Reason:      "repository working tree is dirty; explicit human decision required",
					Payload:     map[string]string{"node_id": node.ID, "error": err.Error()},
				})
				if appErr == nil {
					st.mu.Lock()
					st.pausedApprovalID = app.ID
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
		if errors.Is(err, context.Canceled) {
			run.Status = domain.RunCancelled
		}
		run.ErrorMsg = errMsg
		run.CompletedAt = &done
		_ = e.db.UpdateRun(bgCtx, run)
		_ = e.db.UpdateTaskStatus(bgCtx, task.ID, domain.TaskFailed, agentID, task.RetryCount)
		return false, err
	}

	summary := res.Summary
	if e.redactor != nil {
		summary = e.redactor.Redact(summary)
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
	st.nodeRuns[node.ID] = run.ID
	st.vars["last_agent_summary"] = summary
	hasVerifyNode := st.hasVerifyNode
	st.mu.Unlock()

	if !hasVerifyNode {
		var diff domain.DiffReport
		if e.workspace != nil && ws.WorktreePath != "" {
			diff, _ = e.workspace.CaptureDiff(ctx, ws)
		}
		if e.verifier != nil {
			rep, vErr := e.verifier.Verify(ctx, task, ws, diff)
			if vErr != nil {
				return false, vErr
			}
			if rep.RunID == "" {
				rep.RunID = run.ID
			}
			_, _ = e.db.InsertVerificationReport(ctx, rep)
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
