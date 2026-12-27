package storage

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"

	"github.com/google/uuid"

	"github.com/victorcarrillodev/v-flow/internal/domain"
	"github.com/victorcarrillodev/v-flow/internal/storage/sqlcgen"
)

func (d *DB) CreateTask(ctx context.Context, t domain.Task) (domain.Task, error) {
	now := time.Now().UTC()
	if t.ID == "" {
		t.ID = uuid.NewString()
	}
	if t.Key == "" {
		if len(t.ID) > 8 {
			t.Key = t.ID[:8]
		} else {
			t.Key = t.ID
		}
	}
	if t.Status == "" {
		t.Status = domain.TaskDraft
	}
	if t.TimeoutSeconds <= 0 {
		t.TimeoutSeconds = 300
	}
	row, err := d.Queries.CreateTask(ctx, sqlcgen.CreateTaskParams{
		ID:                     t.ID,
		ProjectID:              t.ProjectID,
		ExecutionID:            t.ExecutionID,
		NodeID:                 t.NodeID,
		Key:                    t.Key,
		Title:                  t.Title,
		Description:            t.Description,
		Prompt:                 t.Prompt,
		AcceptanceCriteriaJson: marshalJSONString(t.AcceptanceCriteria, "[]"),
		Status:                 string(t.Status),
		Priority:               int64(t.Priority),
		AssignedAgentID:        t.AssignedAgentID,
		RequiredCapsJson:       marshalJSONString(t.RequiredCaps, "[]"),
		MaxRetries:             int64(t.MaxRetries),
		RetryCount:             int64(t.RetryCount),
		TimeoutSeconds:         int64(t.TimeoutSeconds),
		MetadataJson:           marshalJSONString(t.Metadata, "{}"),
		CreatedAt:              formatTime(now),
		UpdatedAt:              formatTime(now),
	})
	if err != nil {
		return domain.Task{}, fmt.Errorf("create task: %w", err)
	}
	return taskFromRow(row), nil
}

func (d *DB) GetTask(ctx context.Context, id string) (domain.Task, error) {
	row, err := d.Queries.GetTask(ctx, id)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return domain.Task{}, fmt.Errorf("%w: task %s", domain.ErrNotFound, id)
		}
		return domain.Task{}, fmt.Errorf("get task: %w", err)
	}
	return taskFromRow(row), nil
}

func (d *DB) ListTasks(ctx context.Context, projectID, executionID string) ([]domain.Task, error) {
	rows, err := d.Queries.ListTasks(ctx, sqlcgen.ListTasksParams{
		Column1:     projectID,
		ProjectID:   projectID,
		Column3:     executionID,
		ExecutionID: executionID,
	})
	if err != nil {
		return nil, fmt.Errorf("list tasks: %w", err)
	}
	out := make([]domain.Task, len(rows))
	for i, r := range rows {
		out[i] = taskFromRow(r)
	}
	return out, nil
}

func (d *DB) UpdateTaskStatus(ctx context.Context, id string, status domain.TaskStatus, agentID string, retryCount int) error {
	return d.Queries.UpdateTaskStatus(ctx, sqlcgen.UpdateTaskStatusParams{
		Status:          string(status),
		AssignedAgentID: agentID,
		RetryCount:      int64(retryCount),
		UpdatedAt:       formatTime(time.Now().UTC()),
		ID:              id,
	})
}

func (d *DB) AddTaskDependency(ctx context.Context, taskID, dependsOnID string) error {
	return d.Queries.AddTaskDependency(ctx, sqlcgen.AddTaskDependencyParams{
		TaskID:      taskID,
		DependsOnID: dependsOnID,
	})
}

func (d *DB) ListTaskDependencies(ctx context.Context, executionID string) ([]domain.TaskDependency, error) {
	rows, err := d.Queries.ListTaskDependencies(ctx, executionID)
	if err != nil {
		return nil, fmt.Errorf("list task dependencies: %w", err)
	}
	out := make([]domain.TaskDependency, len(rows))
	for i, r := range rows {
		out[i] = domain.TaskDependency{
			TaskID:      r.TaskID,
			DependsOnID: r.DependsOnID,
		}
	}
	return out, nil
}

func taskFromRow(r sqlcgen.Task) domain.Task {
	return domain.Task{
		ID:                 r.ID,
		ProjectID:          r.ProjectID,
		ExecutionID:        r.ExecutionID,
		NodeID:             r.NodeID,
		Key:                r.Key,
		Title:              r.Title,
		Description:        r.Description,
		Prompt:             r.Prompt,
		AcceptanceCriteria: unmarshalStringSlice(r.AcceptanceCriteriaJson),
		Status:             domain.TaskStatus(r.Status),
		Priority:           int(r.Priority),
		AssignedAgentID:    r.AssignedAgentID,
		RequiredCaps:       unmarshalStringSlice(r.RequiredCapsJson),
		MaxRetries:         int(r.MaxRetries),
		RetryCount:         int(r.RetryCount),
		TimeoutSeconds:     int(r.TimeoutSeconds),
		Metadata:           unmarshalStringMap(r.MetadataJson),
		CreatedAt:          parseTime(r.CreatedAt),
		UpdatedAt:          parseTime(r.UpdatedAt),
	}
}

func (d *DB) CreateRun(ctx context.Context, r domain.Run) (domain.Run, error) {
	now := time.Now().UTC()
	if r.ID == "" {
		r.ID = uuid.NewString()
	}
	if r.Attempt < 1 {
		r.Attempt = 1
	}
	if r.Status == "" {
		r.Status = domain.RunPending
	}
	row, err := d.Queries.CreateRun(ctx, sqlcgen.CreateRunParams{
		ID:               r.ID,
		ProjectID:        r.ProjectID,
		ExecutionID:      r.ExecutionID,
		TaskID:           r.TaskID,
		AgentID:          r.AgentID,
		WorkspaceID:      r.WorkspaceID,
		Attempt:          int64(r.Attempt),
		Status:           string(r.Status),
		AgentSummary:     r.AgentSummary,
		ErrorMsg:         r.ErrorMsg,
		InputTokens:      int64(r.InputTokens),
		OutputTokens:     int64(r.OutputTokens),
		TotalTokens:      int64(r.TotalTokens),
		EstimatedCostUsd: r.EstimatedCost,
		DiffArtifactSha:  r.DiffArtifactSHA,
		StartedAt:        formatNullTime(r.StartedAt),
		CompletedAt:      formatNullTime(r.CompletedAt),
		CreatedAt:        formatTime(now),
		UpdatedAt:        formatTime(now),
	})
	if err != nil {
		return domain.Run{}, fmt.Errorf("create run: %w", err)
	}
	return runFromRow(row), nil
}

func (d *DB) GetRun(ctx context.Context, id string) (domain.Run, error) {
	row, err := d.Queries.GetRun(ctx, id)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return domain.Run{}, fmt.Errorf("%w: run %s", domain.ErrNotFound, id)
		}
		return domain.Run{}, fmt.Errorf("get run: %w", err)
	}
	return runFromRow(row), nil
}

func (d *DB) ListRuns(ctx context.Context, taskID, executionID string) ([]domain.Run, error) {
	rows, err := d.Queries.ListRuns(ctx, sqlcgen.ListRunsParams{
		Column1:     taskID,
		TaskID:      taskID,
		Column3:     executionID,
		ExecutionID: executionID,
	})
	if err != nil {
		return nil, fmt.Errorf("list runs: %w", err)
	}
	out := make([]domain.Run, len(rows))
	for i, r := range rows {
		out[i] = runFromRow(r)
	}
	return out, nil
}

func (d *DB) ListRunsByStatuses(ctx context.Context, statuses []domain.RunStatus) ([]domain.Run, error) {
	raw := make([]string, len(statuses))
	for i, s := range statuses {
		raw[i] = string(s)
	}
	rows, err := d.Queries.ListRunsByStatuses(ctx, raw)
	if err != nil {
		return nil, fmt.Errorf("list runs by statuses: %w", err)
	}
	out := make([]domain.Run, len(rows))
	for i, r := range rows {
		out[i] = runFromRow(r)
	}
	return out, nil
}

func (d *DB) UpdateRun(ctx context.Context, r domain.Run) error {
	return d.Queries.UpdateRun(ctx, sqlcgen.UpdateRunParams{
		WorkspaceID:      r.WorkspaceID,
		Status:           string(r.Status),
		AgentSummary:     r.AgentSummary,
		ErrorMsg:         r.ErrorMsg,
		InputTokens:      int64(r.InputTokens),
		OutputTokens:     int64(r.OutputTokens),
		TotalTokens:      int64(r.TotalTokens),
		EstimatedCostUsd: r.EstimatedCost,
		DiffArtifactSha:  r.DiffArtifactSHA,
		StartedAt:        formatNullTime(r.StartedAt),
		CompletedAt:      formatNullTime(r.CompletedAt),
		UpdatedAt:        formatTime(time.Now().UTC()),
		ID:               r.ID,
	})
}

func runFromRow(r sqlcgen.Run) domain.Run {
	return domain.Run{
		ID:              r.ID,
		ProjectID:       r.ProjectID,
		ExecutionID:     r.ExecutionID,
		TaskID:          r.TaskID,
		AgentID:         r.AgentID,
		WorkspaceID:     r.WorkspaceID,
		Attempt:         int(r.Attempt),
		Status:          domain.RunStatus(r.Status),
		AgentSummary:    r.AgentSummary,
		ErrorMsg:        r.ErrorMsg,
		InputTokens:     int(r.InputTokens),
		OutputTokens:    int(r.OutputTokens),
		TotalTokens:     int(r.TotalTokens),
		EstimatedCost:   r.EstimatedCostUsd,
		DiffArtifactSHA: r.DiffArtifactSha,
		StartedAt:       parseNullTime(r.StartedAt),
		CompletedAt:     parseNullTime(r.CompletedAt),
		CreatedAt:       parseTime(r.CreatedAt),
		UpdatedAt:       parseTime(r.UpdatedAt),
	}
}

// UpdateRunDiffSHA updates only diff_artifact_sha and updated_at without clobbering status or metrics.
func (d *DB) UpdateRunDiffSHA(ctx context.Context, runID, sha string) error {
	if runID == "" || sha == "" {
		return nil
	}
	_, err := d.SQL.ExecContext(
		ctx,
		`UPDATE runs SET diff_artifact_sha = ?, updated_at = ? WHERE id = ?`,
		sha,
		formatTime(time.Now().UTC()),
		runID,
	)
	return err
}
