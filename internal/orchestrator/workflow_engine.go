package orchestrator

import (
	"context"
	"errors"
	"fmt"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/victorcarrillodev/v-flow/internal/application"
	"github.com/victorcarrillodev/v-flow/internal/domain"
	"github.com/victorcarrillodev/v-flow/internal/security"
	"github.com/victorcarrillodev/v-flow/internal/storage"
)

// WorkflowEngine executes validated declarative 10-node WorkflowDefinitions
// with conditional edge routing, checkpoint/resume, and bounded parallel fan-out.
type WorkflowEngine struct {
	db          *storage.DB
	bus         domain.EventBus
	registry    *application.AgentRegistry
	workspace   domain.WorkspaceManager
	verifier    domain.VerificationRunner
	secrets     *security.SecretStore
	redactor    domain.SecretRedactor
	maxConc     int
	regRunCxl   func(runID string, cancel context.CancelFunc)
	unregRunCxl func(runID string)
}

// NewWorkflowEngine creates a WorkflowEngine backed by db and Phase 2 ports.
func NewWorkflowEngine(
	db *storage.DB,
	bus domain.EventBus,
	registry *application.AgentRegistry,
	workspace domain.WorkspaceManager,
	verifier domain.VerificationRunner,
	maxConc int,
) *WorkflowEngine {
	if maxConc < 1 {
		maxConc = 2
	}
	return &WorkflowEngine{
		db:        db,
		bus:       bus,
		registry:  registry,
		workspace: workspace,
		verifier:  verifier,
		maxConc:   maxConc,
	}
}

// SetSecurity configures SecretStore and SecretRedactor for agent execution and output scrubbing.
func (e *WorkflowEngine) SetSecurity(secrets *security.SecretStore, redactor domain.SecretRedactor) {
	e.secrets = secrets
	e.redactor = redactor
}

// SetRunCanceler wires run-level cancellation registration hooks (used by Controller).
func (e *WorkflowEngine) SetRunCanceler(reg func(string, context.CancelFunc), unreg func(string)) {
	e.regRunCxl = reg
	e.unregRunCxl = unreg
}

type execState struct {
	mu               sync.Mutex
	project          domain.Project
	execution        domain.Execution
	vars             map[string]string
	lastTask         domain.Task
	lastRun          domain.Run
	lastWS           domain.Workspace
	lastDiff         domain.DiffReport
	nodeRuns         map[string]string
	hasVerifyNode    bool
	pausedApprovalID string
}

type nodeOutcome struct {
	nodeID string
	paused bool
	cond   *bool
	err    error
}

// Execute creates an Execution and runs def synchronously (used by tests and direct callers).
func (e *WorkflowEngine) Execute(ctx context.Context, project domain.Project, wfID string, def domain.WorkflowDefinition, vars map[string]string) (domain.Execution, error) {
	if _, err := domain.ValidateWorkflow(def); err != nil {
		return domain.Execution{}, err
	}

	now := time.Now().UTC()
	execVars := make(map[string]string, len(vars))
	for k, v := range vars {
		execVars[k] = v
	}

	ex, err := e.db.CreateExecution(ctx, domain.Execution{
		ProjectID:  project.ID,
		WorkflowID: wfID,
		Name:       def.Name,
		Status:     domain.ExecutionRunning,
		Variables:  execVars,
		StartedAt:  &now,
	})
	if err != nil {
		return domain.Execution{}, err
	}
	return e.executeExisting(ctx, ex, project, def, nil)
}

func (e *WorkflowEngine) executeExisting(
	ctx context.Context,
	ex domain.Execution,
	project domain.Project,
	def domain.WorkflowDefinition,
	resumeFrom *domain.WorkflowCheckpoint,
) (domain.Execution, error) {
	nodeMap := make(map[string]domain.WorkflowNode, len(def.Nodes))
	inEdges := make(map[string][]domain.WorkflowEdge, len(def.Nodes))
	outEdges := make(map[string][]domain.WorkflowEdge, len(def.Nodes))
	hasVerify := false
	for _, n := range def.Nodes {
		nodeMap[n.ID] = n
		if n.Type == domain.NodeVerification {
			hasVerify = true
		}
	}
	for _, edge := range def.Edges {
		inEdges[edge.Target] = append(inEdges[edge.Target], edge)
		outEdges[edge.Source] = append(outEdges[edge.Source], edge)
	}

	edgeKey := func(edge domain.WorkflowEdge) string {
		if edge.ID != "" {
			return edge.ID
		}
		return edge.Source + "->" + edge.Target + ":" + edge.Condition
	}

	completed := make(map[string]bool, len(def.Nodes))
	skipped := make(map[string]bool, len(def.Nodes))
	edgeActive := make(map[string]bool, len(def.Edges))
	vars := make(map[string]string, len(ex.Variables))
	for k, v := range ex.Variables {
		vars[k] = v
	}
	nodeRuns := make(map[string]string)

	var lastTask domain.Task
	var lastRun domain.Run
	var lastWS domain.Workspace

	if resumeFrom != nil {
		for k, v := range resumeFrom.Completed {
			completed[k] = v
		}
		for k, v := range resumeFrom.Skipped {
			skipped[k] = v
		}
		for k, v := range resumeFrom.EdgeActive {
			edgeActive[k] = v
		}
		for k, v := range resumeFrom.Vars {
			vars[k] = v
		}
		for k, v := range resumeFrom.NodeRuns {
			nodeRuns[k] = v
		}
		if resumeFrom.PausedNodeID != "" {
			if vars["pause_mode"] == "retry_node" {
				vars["allow_dirty_"+resumeFrom.PausedNodeID] = "true"
				delete(vars, "pause_mode")
			} else {
				completed[resumeFrom.PausedNodeID] = true
				for _, edge := range outEdges[resumeFrom.PausedNodeID] {
					edgeActive[edgeKey(edge)] = true
				}
				e.emit(ctx, ex, "", "", "node.completed", map[string]string{
					"node_id":   resumeFrom.PausedNodeID,
					"node_type": string(nodeMap[resumeFrom.PausedNodeID].Type),
					"resumed":   "true",
				})
			}
		}
		lastRunID := vars["last_run_id"]
		if lastRunID == "" {
			for _, rid := range nodeRuns {
				if rid != "" {
					lastRunID = rid
					break
				}
			}
		}
		if lastRunID != "" && e.db != nil {
			if r, rErr := e.db.GetRun(ctx, lastRunID); rErr == nil {
				lastRun = r
				if r.TaskID != "" {
					if t, tErr := e.db.GetTask(ctx, r.TaskID); tErr == nil {
						lastTask = t
					}
				}
				if ws, wsErr := e.db.GetWorkspaceByRun(ctx, r.ID); wsErr == nil {
					lastWS = ws
				}
			}
		}
		e.emit(ctx, ex, "", "", "execution.resumed", map[string]string{"workflow": def.Name})
	} else {
		e.emit(ctx, ex, "", "", "execution.started", map[string]string{"workflow": def.Name})
	}

	state := &execState{
		project:       project,
		execution:     ex,
		vars:          vars,
		lastTask:      lastTask,
		lastRun:       lastRun,
		lastWS:        lastWS,
		nodeRuns:      nodeRuns,
		hasVerifyNode: hasVerify,
	}

	persistStatus := func(status domain.ExecutionStatus, errMsg string, completedAt *time.Time) {
		bgCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		_ = e.db.UpdateExecutionStatus(bgCtx, ex.ID, status, errMsg, ex.StartedAt, completedAt)
	}

	sem := make(chan struct{}, e.maxConc)
	for len(completed)+len(skipped) < len(def.Nodes) {
		if ctx.Err() != nil {
			now := time.Now().UTC()
			persistStatus(domain.ExecutionCancelled, ctx.Err().Error(), &now)
			ex.Status = domain.ExecutionCancelled
			ex.ErrorMsg = ctx.Err().Error()
			return ex, ctx.Err()
		}

		var wave []string
		madeProgress := false
		for id := range nodeMap {
			if completed[id] || skipped[id] {
				continue
			}
			in := inEdges[id]
			if len(in) == 0 {
				wave = append(wave, id)
				continue
			}
			allResolved := true
			anyActive := false
			for _, edge := range in {
				if !completed[edge.Source] && !skipped[edge.Source] {
					allResolved = false
					break
				}
				if completed[edge.Source] && edgeActive[edgeKey(edge)] {
					anyActive = true
				}
			}
			if !allResolved {
				continue
			}
			if !anyActive {
				skipped[id] = true
				madeProgress = true
				e.emit(ctx, ex, "", "", "node.skipped", map[string]string{"node_id": id, "node_type": string(nodeMap[id].Type)})
				continue
			}
			wave = append(wave, id)
		}

		if len(wave) == 0 {
			if !madeProgress {
				now := time.Now().UTC()
				err := fmt.Errorf("%w: workflow stalled with unresolved cyclic or disconnected nodes", domain.ErrInvalidWorkflow)
				persistStatus(domain.ExecutionFailed, err.Error(), &now)
				ex.Status = domain.ExecutionFailed
				ex.ErrorMsg = err.Error()
				return ex, err
			}
			continue
		}
		sort.Strings(wave)

		outcomes := make([]nodeOutcome, len(wave))
		var wg sync.WaitGroup
		for i, nodeID := range wave {
			wg.Add(1)
			go func(idx int, id string) {
				defer wg.Done()
				sem <- struct{}{}
				defer func() { <-sem }()

				node := nodeMap[id]
				e.emit(ctx, ex, "", "", "node.started", map[string]string{"node_id": node.ID, "node_type": string(node.Type)})
				paused, condResult, execErr := e.executeNode(ctx, state, node)
				outcomes[idx] = nodeOutcome{
					nodeID: id,
					paused: paused,
					cond:   condResult,
					err:    execErr,
				}
			}(i, nodeID)
		}
		wg.Wait()

		pausedNodeID := ""
		for _, out := range outcomes {
			node := nodeMap[out.nodeID]
			if out.err != nil {
				if errors.Is(out.err, context.Canceled) || errors.Is(ctx.Err(), context.Canceled) {
					now := time.Now().UTC()
					persistStatus(domain.ExecutionCancelled, out.err.Error(), &now)
					_ = e.db.DeleteWorkflowCheckpoint(context.Background(), ex.ID)
					ex.Status = domain.ExecutionCancelled
					ex.ErrorMsg = out.err.Error()
					return ex, out.err
				}
				now := time.Now().UTC()
				errMsg := out.err.Error()
				if e.redactor != nil {
					errMsg = e.redactor.Redact(errMsg)
				}
				persistStatus(domain.ExecutionFailed, errMsg, &now)
				ex.Status = domain.ExecutionFailed
				ex.ErrorMsg = errMsg
				e.emit(context.Background(), ex, "", "", "execution.failed", map[string]string{"node_id": out.nodeID, "error": errMsg})
				return ex, out.err
			}
			if out.paused {
				pausedNodeID = out.nodeID
				continue
			}
			completed[out.nodeID] = true
			for _, edge := range outEdges[out.nodeID] {
				edgeActive[edgeKey(edge)] = shouldActivateEdge(edge, out.cond)
			}
			e.emit(ctx, ex, "", "", "node.completed", map[string]string{"node_id": node.ID, "node_type": string(node.Type)})
		}

		if pausedNodeID != "" {
			state.mu.Lock()
			cp := domain.WorkflowCheckpoint{
				ExecutionID:  ex.ID,
				Completed:    completed,
				Skipped:      skipped,
				EdgeActive:   edgeActive,
				Vars:         state.vars,
				NodeRuns:     state.nodeRuns,
				PausedNodeID: pausedNodeID,
				ApprovalID:   state.pausedApprovalID,
			}
			state.mu.Unlock()
			bgCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
			_ = e.db.UpsertWorkflowCheckpoint(bgCtx, cp)
			cancel()
			persistStatus(domain.ExecutionPaused, "waiting for human approval", nil)
			ex.Status = domain.ExecutionPaused
			return ex, nil
		}
	}

	done := time.Now().UTC()
	bgCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	_ = e.db.DeleteWorkflowCheckpoint(bgCtx, ex.ID)
	cancel()
	persistStatus(domain.ExecutionSucceeded, "", &done)
	ex.Status = domain.ExecutionSucceeded
	ex.CompletedAt = &done
	e.emit(ctx, ex, "", "", "execution.completed", map[string]string{"status": "succeeded"})
	return ex, nil
}

func shouldActivateEdge(edge domain.WorkflowEdge, condResult *bool) bool {
	cond := strings.ToLower(strings.TrimSpace(edge.Condition))
	if cond == "" || condResult == nil {
		return true
	}
	want := cond == "true" || cond == "yes" || cond == "1"
	if cond == "false" || cond == "no" || cond == "0" {
		want = false
	} else if !want {
		return true
	}
	return *condResult == want
}

func (e *WorkflowEngine) emit(ctx context.Context, ex domain.Execution, taskID, runID, evtType string, payload map[string]string) {
	if e.bus == nil {
		return
	}
	_, _ = e.bus.Publish(ctx, domain.Event{
		ProjectID:   ex.ProjectID,
		ExecutionID: ex.ID,
		TaskID:      taskID,
		RunID:       runID,
		Actor:       "system:workflow_engine",
		Type:        evtType,
		Payload:     payload,
	})
}
