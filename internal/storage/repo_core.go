package storage

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"

	"github.com/victorcarrillodev/v-flow/internal/domain"
	"github.com/victorcarrillodev/v-flow/internal/storage/sqlcgen"
)

func (d *DB) CreateProject(ctx context.Context, p domain.Project) (domain.Project, error) {
	now := time.Now().UTC()
	if p.ID == "" {
		p.ID = uuid.NewString()
	}
	if p.DefaultBranch == "" {
		p.DefaultBranch = "main"
	}
	if p.CreatedAt.IsZero() {
		p.CreatedAt = now
	}
	p.UpdatedAt = now

	row, err := d.Queries.CreateProject(ctx, sqlcgen.CreateProjectParams{
		ID:                p.ID,
		Name:              p.Name,
		RepoPath:          p.RepoPath,
		DefaultBranch:     p.DefaultBranch,
		DetectedStackJson: marshalJSONString(p.DetectedStack, "[]"),
		ConfigJson:        defaultString(p.ConfigJSON, "{}"),
		CreatedAt:         formatTime(p.CreatedAt),
		UpdatedAt:         formatTime(p.UpdatedAt),
	})
	if err != nil {
		return domain.Project{}, fmt.Errorf("create project: %w", err)
	}
	return projectFromRow(row), nil
}

func (d *DB) GetProject(ctx context.Context, id string) (domain.Project, error) {
	row, err := d.Queries.GetProject(ctx, id)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return domain.Project{}, fmt.Errorf("%w: project %s", domain.ErrNotFound, id)
		}
		return domain.Project{}, fmt.Errorf("get project: %w", err)
	}
	return projectFromRow(row), nil
}

func (d *DB) ListProjects(ctx context.Context) ([]domain.Project, error) {
	rows, err := d.Queries.ListProjects(ctx)
	if err != nil {
		return nil, fmt.Errorf("list projects: %w", err)
	}
	out := make([]domain.Project, len(rows))
	for i, r := range rows {
		out[i] = projectFromRow(r)
	}
	return out, nil
}

func (d *DB) DeleteProject(ctx context.Context, id string) error {
	if _, err := d.GetProject(ctx, id); err != nil {
		return err
	}
	if err := d.Queries.DeleteProject(ctx, id); err != nil {
		return fmt.Errorf("delete project: %w", err)
	}
	return nil
}

func projectFromRow(r sqlcgen.Project) domain.Project {
	return domain.Project{
		ID:            r.ID,
		Name:          r.Name,
		RepoPath:      r.RepoPath,
		DefaultBranch: r.DefaultBranch,
		DetectedStack: unmarshalStringSlice(r.DetectedStackJson),
		ConfigJSON:    r.ConfigJson,
		CreatedAt:     parseTime(r.CreatedAt),
		UpdatedAt:     parseTime(r.UpdatedAt),
	}
}

func (d *DB) CreateWorkflow(ctx context.Context, wf domain.Workflow) (domain.Workflow, error) {
	now := time.Now().UTC()
	if wf.ID == "" {
		wf.ID = uuid.NewString()
	}
	if wf.SchemaVersion == "" {
		wf.SchemaVersion = "1.0"
	}
	if wf.Version < 1 {
		wf.Version = 1
	}
	row, err := d.Queries.CreateWorkflow(ctx, sqlcgen.CreateWorkflowParams{
		ID:             wf.ID,
		ProjectID:      wf.ProjectID,
		Name:           wf.Name,
		Description:    wf.Description,
		SchemaVersion:  wf.SchemaVersion,
		DefinitionYaml: wf.DefinitionYAML,
		Version:        int64(wf.Version),
		CreatedAt:      formatTime(now),
		UpdatedAt:      formatTime(now),
	})
	if err != nil {
		return domain.Workflow{}, fmt.Errorf("create workflow: %w", err)
	}
	return workflowFromRow(row), nil
}

func (d *DB) GetWorkflow(ctx context.Context, id string) (domain.Workflow, error) {
	row, err := d.Queries.GetWorkflow(ctx, id)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return domain.Workflow{}, fmt.Errorf("%w: workflow %s", domain.ErrNotFound, id)
		}
		return domain.Workflow{}, fmt.Errorf("get workflow: %w", err)
	}
	return workflowFromRow(row), nil
}

func (d *DB) ListWorkflows(ctx context.Context, projectID string) ([]domain.Workflow, error) {
	rows, err := d.Queries.ListWorkflows(ctx, sqlcgen.ListWorkflowsParams{
		Column1:   projectID,
		ProjectID: projectID,
	})
	if err != nil {
		return nil, fmt.Errorf("list workflows: %w", err)
	}
	out := make([]domain.Workflow, len(rows))
	for i, r := range rows {
		out[i] = workflowFromRow(r)
	}
	return out, nil
}

func (d *DB) UpdateWorkflow(ctx context.Context, wf domain.Workflow) (domain.Workflow, error) {
	if wf.SchemaVersion == "" {
		wf.SchemaVersion = "1.0"
	}
	row, err := d.Queries.UpdateWorkflow(ctx, sqlcgen.UpdateWorkflowParams{
		Name:           wf.Name,
		Description:    wf.Description,
		SchemaVersion:  wf.SchemaVersion,
		DefinitionYaml: wf.DefinitionYAML,
		UpdatedAt:      formatTime(time.Now().UTC()),
		ID:             wf.ID,
	})
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return domain.Workflow{}, fmt.Errorf("%w: workflow %s", domain.ErrNotFound, wf.ID)
		}
		return domain.Workflow{}, fmt.Errorf("update workflow: %w", err)
	}
	return workflowFromRow(row), nil
}

func workflowFromRow(r sqlcgen.Workflow) domain.Workflow {
	return domain.Workflow{
		ID:             r.ID,
		ProjectID:      r.ProjectID,
		Name:           r.Name,
		Description:    r.Description,
		SchemaVersion:  r.SchemaVersion,
		DefinitionYAML: r.DefinitionYaml,
		Version:        int(r.Version),
		CreatedAt:      parseTime(r.CreatedAt),
		UpdatedAt:      parseTime(r.UpdatedAt),
	}
}

func (d *DB) CreateExecution(ctx context.Context, ex domain.Execution) (domain.Execution, error) {
	now := time.Now().UTC()
	if ex.ID == "" {
		ex.ID = uuid.NewString()
	}
	if ex.Status == "" {
		ex.Status = domain.ExecutionPending
	}
	var wfID sql.NullString
	if ex.WorkflowID != "" {
		wfID = sql.NullString{String: ex.WorkflowID, Valid: true}
	}
	row, err := d.Queries.CreateExecution(ctx, sqlcgen.CreateExecutionParams{
		ID:            ex.ID,
		ProjectID:     ex.ProjectID,
		WorkflowID:    wfID,
		Name:          ex.Name,
		Status:        string(ex.Status),
		VariablesJson: marshalJSONString(ex.Variables, "{}"),
		ErrorMsg:      ex.ErrorMsg,
		StartedAt:     formatNullTime(ex.StartedAt),
		CompletedAt:   formatNullTime(ex.CompletedAt),
		CreatedAt:     formatTime(now),
		UpdatedAt:     formatTime(now),
	})
	if err != nil {
		return domain.Execution{}, fmt.Errorf("create execution: %w", err)
	}
	return executionFromRow(row), nil
}

func (d *DB) GetExecution(ctx context.Context, id string) (domain.Execution, error) {
	row, err := d.Queries.GetExecution(ctx, id)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return domain.Execution{}, fmt.Errorf("%w: execution %s", domain.ErrNotFound, id)
		}
		return domain.Execution{}, fmt.Errorf("get execution: %w", err)
	}
	return executionFromRow(row), nil
}

func (d *DB) ListExecutions(ctx context.Context, projectID string) ([]domain.Execution, error) {
	rows, err := d.Queries.ListExecutions(ctx, sqlcgen.ListExecutionsParams{
		Column1:   projectID,
		ProjectID: projectID,
	})
	if err != nil {
		return nil, fmt.Errorf("list executions: %w", err)
	}
	out := make([]domain.Execution, len(rows))
	for i, r := range rows {
		out[i] = executionFromRow(r)
	}
	return out, nil
}

func (d *DB) UpdateExecutionStatus(ctx context.Context, id string, status domain.ExecutionStatus, errMsg string, startedAt, completedAt *time.Time) error {
	return d.Queries.UpdateExecutionStatus(ctx, sqlcgen.UpdateExecutionStatusParams{
		Status:      string(status),
		ErrorMsg:    errMsg,
		StartedAt:   formatNullTime(startedAt),
		CompletedAt: formatNullTime(completedAt),
		UpdatedAt:   formatTime(time.Now().UTC()),
		ID:          id,
	})
}

func executionFromRow(r sqlcgen.Execution) domain.Execution {
	return domain.Execution{
		ID:          r.ID,
		ProjectID:   r.ProjectID,
		WorkflowID:  r.WorkflowID.String,
		Name:        r.Name,
		Status:      domain.ExecutionStatus(r.Status),
		Variables:   unmarshalStringMap(r.VariablesJson),
		ErrorMsg:    r.ErrorMsg,
		StartedAt:   parseNullTime(r.StartedAt),
		CompletedAt: parseNullTime(r.CompletedAt),
		CreatedAt:   parseTime(r.CreatedAt),
		UpdatedAt:   parseTime(r.UpdatedAt),
	}
}

func (d *DB) UpsertWorkflowCheckpoint(ctx context.Context, cp domain.WorkflowCheckpoint) error {
	return d.Queries.UpsertWorkflowCheckpoint(ctx, sqlcgen.UpsertWorkflowCheckpointParams{
		ExecutionID:    cp.ExecutionID,
		CompletedJson:  marshalJSONString(cp.Completed, "{}"),
		SkippedJson:    marshalJSONString(cp.Skipped, "{}"),
		EdgeActiveJson: marshalJSONString(cp.EdgeActive, "{}"),
		VarsJson:       marshalJSONString(cp.Vars, "{}"),
		NodeRunsJson:   marshalJSONString(cp.NodeRuns, "{}"),
		PausedNodeID:   cp.PausedNodeID,
		ApprovalID:     cp.ApprovalID,
		UpdatedAt:      formatTime(time.Now().UTC()),
	})
}

func (d *DB) GetWorkflowCheckpoint(ctx context.Context, executionID string) (domain.WorkflowCheckpoint, error) {
	row, err := d.Queries.GetWorkflowCheckpoint(ctx, executionID)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return domain.WorkflowCheckpoint{}, fmt.Errorf("%w: checkpoint for execution %s", domain.ErrNotFound, executionID)
		}
		return domain.WorkflowCheckpoint{}, fmt.Errorf("get workflow checkpoint: %w", err)
	}
	unmarshalBoolMap := func(raw string) map[string]bool {
		out := make(map[string]bool)
		if raw != "" {
			_ = json.Unmarshal([]byte(raw), &out)
		}
		return out
	}
	return domain.WorkflowCheckpoint{
		ExecutionID:  row.ExecutionID,
		Completed:    unmarshalBoolMap(row.CompletedJson),
		Skipped:      unmarshalBoolMap(row.SkippedJson),
		EdgeActive:   unmarshalBoolMap(row.EdgeActiveJson),
		Vars:         unmarshalStringMap(row.VarsJson),
		NodeRuns:     unmarshalStringMap(row.NodeRunsJson),
		PausedNodeID: row.PausedNodeID,
		ApprovalID:   row.ApprovalID,
		UpdatedAt:    parseTime(row.UpdatedAt),
	}, nil
}

func (d *DB) DeleteWorkflowCheckpoint(ctx context.Context, executionID string) error {
	return d.Queries.DeleteWorkflowCheckpoint(ctx, executionID)
}

func defaultString(val, fallback string) string {
	if val == "" {
		return fallback
	}
	return val
}
