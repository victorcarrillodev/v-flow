package orchestrator

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"

	"github.com/google/uuid"

	"github.com/victorcarrillodev/v-flow/internal/application"
	"github.com/victorcarrillodev/v-flow/internal/domain"
	"github.com/victorcarrillodev/v-flow/internal/storage"
)

// PlanDraft matches packages/contracts/schemas/plan-draft.v1.schema.json.
type PlanDraft struct {
	SchemaVersion string          `json:"schema_version"`
	Summary       string          `json:"summary,omitempty"`
	Tasks         []PlanDraftTask `json:"tasks"`
}

// PlanDraftTask describes a single task proposed by a human or agent plan.
type PlanDraftTask struct {
	Key                string   `json:"key"`
	Title              string   `json:"title"`
	Description        string   `json:"description,omitempty"`
	Prompt             string   `json:"prompt,omitempty"`
	DependsOn          []string `json:"depends_on,omitempty"`
	AcceptanceCriteria []string `json:"acceptance_criteria,omitempty"`
	RequiredCaps       []string `json:"required_caps,omitempty"`
}

// Planner implements dual-mode planning: manual/template and "Plan with Agent".
type Planner struct {
	db       *storage.DB
	registry *application.AgentRegistry
	bus      domain.EventBus
}

// NewPlanner constructs a dual-mode Planner.
func NewPlanner(db *storage.DB, registry *application.AgentRegistry, bus domain.EventBus) *Planner {
	return &Planner{db: db, registry: registry, bus: bus}
}

// CreateManualPlan validates and persists a manual/template task DAG in planned state.
func (p *Planner) CreateManualPlan(ctx context.Context, projectID, name string, draft PlanDraft) (domain.Execution, []domain.Task, error) {
	if err := validatePlanDraft(draft); err != nil {
		return domain.Execution{}, nil, err
	}
	ex, err := p.db.CreateExecution(ctx, domain.Execution{
		ProjectID: projectID,
		Name:      name,
		Status:    domain.ExecutionPending,
	})
	if err != nil {
		return domain.Execution{}, nil, err
	}
	tasks, err := p.persistDraftTasks(ctx, projectID, ex.ID, draft)
	if err != nil {
		return domain.Execution{}, nil, err
	}
	return ex, tasks, nil
}

// PlanWithAgent invokes an agent in read-only planning mode, strictly validates the
// returned JSON draft against plan-draft.v1 + DAG acyclicity, persists tasks as planned,
// and creates a durable plan_approval gate before anything can become ready.
func (p *Planner) PlanWithAgent(ctx context.Context, projectID, agentID, goal, workDir string) (domain.Execution, domain.Approval, error) {
	if agentID == "" {
		agentID = "mock"
	}
	adapter, err := p.registry.Get(agentID)
	if err != nil {
		return domain.Execution{}, domain.Approval{}, err
	}

	handle, err := adapter.StartRun(ctx, domain.AgentRunRequest{
		RunID:   "plan-" + uuid.NewString()[:8],
		TaskID:  "plan-task",
		WorkDir: workDir,
		Prompt:  goal,
		Mode:    "plan",
	})
	if err != nil {
		return domain.Execution{}, domain.Approval{}, err
	}
	for range handle.Events() {
	}
	res, err := handle.Wait()
	if err != nil {
		return domain.Execution{}, domain.Approval{}, fmt.Errorf("planning agent failed: %w", err)
	}

	var draft PlanDraft
	if err := json.Unmarshal([]byte(strings.TrimSpace(res.Summary)), &draft); err != nil {
		return domain.Execution{}, domain.Approval{}, fmt.Errorf("%w: invalid plan draft JSON: %w", domain.ErrValidation, err)
	}
	if err := validatePlanDraft(draft); err != nil {
		return domain.Execution{}, domain.Approval{}, err
	}

	ex, err := p.db.CreateExecution(ctx, domain.Execution{
		ProjectID: projectID,
		Name:      "plan: " + goal,
		Status:    domain.ExecutionPending,
	})
	if err != nil {
		return domain.Execution{}, domain.Approval{}, err
	}
	if _, err := p.persistDraftTasks(ctx, projectID, ex.ID, draft); err != nil {
		return domain.Execution{}, domain.Approval{}, err
	}

	app, err := p.db.CreateApproval(ctx, domain.Approval{
		ProjectID:   projectID,
		ExecutionID: ex.ID,
		GateType:    domain.GatePlanApproval,
		Status:      domain.ApprovalPending,
		RiskLevel:   "low",
		Reason:      "review agent-generated plan draft before marking tasks ready",
		Payload:     map[string]string{"agent_id": agentID, "summary": draft.Summary, "task_count": fmt.Sprintf("%d", len(draft.Tasks))},
	})
	if err != nil {
		return domain.Execution{}, domain.Approval{}, err
	}
	if p.bus != nil {
		_, _ = p.bus.Publish(ctx, domain.Event{
			ProjectID:   projectID,
			ExecutionID: ex.ID,
			Actor:       "system:planner",
			Type:        "approval.requested",
			Payload:     map[string]string{"approval_id": app.ID, "gate_type": string(domain.GatePlanApproval)},
		})
	}
	return ex, app, nil
}

// ApprovePlan transitions planned tasks of executionID to ready after approval is confirmed.
func (p *Planner) ApprovePlan(ctx context.Context, executionID, approvalID string) error {
	app, err := p.db.GetApproval(ctx, approvalID)
	if err != nil {
		return err
	}
	if app.Status != domain.ApprovalApproved {
		return fmt.Errorf("%w: plan approval %s is %s", domain.ErrApprovalRequired, approvalID, app.Status)
	}
	if app.GateType != domain.GatePlanApproval {
		return fmt.Errorf("%w: approval %s gate_type is %s, expected plan_approval", domain.ErrApprovalRequired, approvalID, app.GateType)
	}
	if app.ExecutionID == "" || app.ExecutionID != executionID {
		return fmt.Errorf("%w: approval %s belongs to a different execution", domain.ErrApprovalRequired, approvalID)
	}
	tasks, err := p.db.ListTasks(ctx, "", executionID)
	if err != nil {
		return err
	}
	for _, t := range tasks {
		if t.Status == domain.TaskPlanned {
			if err := p.db.UpdateTaskStatus(ctx, t.ID, domain.TaskReady, t.AssignedAgentID, t.RetryCount); err != nil {
				return err
			}
		}
	}
	return nil
}

func (p *Planner) persistDraftTasks(ctx context.Context, projectID, execID string, draft PlanDraft) ([]domain.Task, error) {
	keyToID := make(map[string]string, len(draft.Tasks))
	created := make([]domain.Task, 0, len(draft.Tasks))
	for _, dt := range draft.Tasks {
		t, err := p.db.CreateTask(ctx, domain.Task{
			ProjectID:          projectID,
			ExecutionID:        execID,
			Key:                dt.Key,
			Title:              dt.Title,
			Description:        dt.Description,
			Prompt:             dt.Prompt,
			AcceptanceCriteria: dt.AcceptanceCriteria,
			RequiredCaps:       dt.RequiredCaps,
			Status:             domain.TaskPlanned,
		})
		if err != nil {
			return nil, err
		}
		keyToID[dt.Key] = t.ID
		created = append(created, t)
	}
	for _, dt := range draft.Tasks {
		taskID := keyToID[dt.Key]
		for _, depKey := range dt.DependsOn {
			if err := p.db.AddTaskDependency(ctx, taskID, keyToID[depKey]); err != nil {
				return nil, err
			}
		}
	}
	return created, nil
}

func validatePlanDraft(draft PlanDraft) error {
	if draft.SchemaVersion != "1.0" {
		return fmt.Errorf("%w: plan draft schema_version must be 1.0", domain.ErrValidation)
	}
	if len(draft.Tasks) == 0 {
		return fmt.Errorf("%w: plan draft must contain at least one task", domain.ErrValidation)
	}
	tasks := make([]domain.Task, 0, len(draft.Tasks))
	var deps []domain.TaskDependency
	for _, dt := range draft.Tasks {
		if strings.TrimSpace(dt.Key) == "" || strings.TrimSpace(dt.Title) == "" {
			return fmt.Errorf("%w: plan draft task requires non-empty key and title", domain.ErrValidation)
		}
		tasks = append(tasks, domain.Task{ID: dt.Key})
		for _, d := range dt.DependsOn {
			deps = append(deps, domain.TaskDependency{TaskID: dt.Key, DependsOnID: d})
		}
	}
	_, err := domain.ValidateTaskDAG(tasks, deps)
	return err
}
