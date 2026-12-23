package orchestrator

import (
	"context"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/victorcarrillodev/v-flow/internal/application"
	"github.com/victorcarrillodev/v-flow/internal/domain"
	"github.com/victorcarrillodev/v-flow/internal/storage"
)

// WorkflowEngine executes validated declarative 10-node WorkflowDefinitions
// with conditional edge routing and bounded parallel fan-out.
type WorkflowEngine struct {
	db        *storage.DB
	bus       domain.EventBus
	registry  *application.AgentRegistry
	workspace domain.WorkspaceManager
	verifier  domain.VerificationRunner
	maxConc   int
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

type execState struct {
	mu        sync.Mutex
	project   domain.Project
	execution domain.Execution
	vars      map[string]string
	lastTask  domain.Task
	lastRun   domain.Run
	lastWS    domain.Workspace
	lastDiff  domain.DiffReport
}

type nodeOutcome struct {
	nodeID string
	paused bool
	cond   *bool
	err    error
}

// Execute validates def and executes reachable nodes in concurrent waves bounded by maxConc.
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
	e.emit(ctx, ex, "", "", "execution.started", map[string]string{"workflow": def.Name})

	nodeMap := make(map[string]domain.WorkflowNode, len(def.Nodes))
	inEdges := make(map[string][]domain.WorkflowEdge, len(def.Nodes))
	outEdges := make(map[string][]domain.WorkflowEdge, len(def.Nodes))
	for _, n := range def.Nodes {
		nodeMap[n.ID] = n
	}
	for _, edge := range def.Edges {
		inEdges[edge.Target] = append(inEdges[edge.Target], edge)
		outEdges[edge.Source] = append(outEdges[edge.Source], edge)
	}

	state := &execState{
		project:   project,
		execution: ex,
		vars:      execVars,
	}

	completed := make(map[string]bool, len(def.Nodes))
	skipped := make(map[string]bool, len(def.Nodes))
	edgeActive := make(map[string]bool, len(def.Edges))

	edgeKey := func(edge domain.WorkflowEdge) string {
		if edge.ID != "" {
			return edge.ID
		}
		return edge.Source + "->" + edge.Target + ":" + edge.Condition
	}

	sem := make(chan struct{}, e.maxConc)
	for len(completed)+len(skipped) < len(def.Nodes) {
		if ctx.Err() != nil {
			_ = e.db.UpdateExecutionStatus(ctx, ex.ID, domain.ExecutionCancelled, ctx.Err().Error(), ex.StartedAt, ptrTime(time.Now().UTC()))
			ex.Status = domain.ExecutionCancelled
			return ex, ctx.Err()
		}

		// Find all nodes whose predecessors are completely resolved.
		var wave []string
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
				e.emit(ctx, ex, "", "", "node.skipped", map[string]string{"node_id": id, "node_type": string(nodeMap[id].Type)})
				continue
			}
			wave = append(wave, id)
		}

		if len(wave) == 0 {
			continue
		}
		sort.Strings(wave)

		// Execute current wave concurrently bounded by e.maxConc.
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

		paused := false
		for _, out := range outcomes {
			node := nodeMap[out.nodeID]
			if out.err != nil {
				_ = e.db.UpdateExecutionStatus(ctx, ex.ID, domain.ExecutionFailed, out.err.Error(), ex.StartedAt, ptrTime(time.Now().UTC()))
				ex.Status = domain.ExecutionFailed
				ex.ErrorMsg = out.err.Error()
				e.emit(ctx, ex, "", "", "execution.failed", map[string]string{"node_id": out.nodeID, "error": out.err.Error()})
				return ex, out.err
			}
			completed[out.nodeID] = true
			if out.paused {
				paused = true
				continue
			}
			for _, edge := range outEdges[out.nodeID] {
				edgeActive[edgeKey(edge)] = shouldActivateEdge(edge, out.cond)
			}
			e.emit(ctx, ex, "", "", "node.completed", map[string]string{"node_id": node.ID, "node_type": string(node.Type)})
		}

		if paused {
			_ = e.db.UpdateExecutionStatus(ctx, ex.ID, domain.ExecutionPaused, "waiting for human approval", ex.StartedAt, nil)
			ex.Status = domain.ExecutionPaused
			return ex, nil
		}
	}

	done := time.Now().UTC()
	_ = e.db.UpdateExecutionStatus(ctx, ex.ID, domain.ExecutionSucceeded, "", ex.StartedAt, &done)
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

func ptrTime(t time.Time) *time.Time { return &t }
