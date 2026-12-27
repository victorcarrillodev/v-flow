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

func (d *DB) UpsertAgent(ctx context.Context, a domain.Agent) (domain.Agent, error) {
	now := time.Now().UTC()
	row, err := d.Queries.UpsertAgent(ctx, sqlcgen.UpsertAgentParams{
		ID:               a.ID,
		Name:             a.Name,
		AdapterType:      a.AdapterType,
		BinaryPath:       a.BinaryPath,
		Version:          a.Version,
		Available:        boolToInt64(a.Available),
		Healthy:          boolToInt64(a.Healthy),
		HealthDetail:     a.HealthDetail,
		NetworkRequired:  boolToInt64(a.NetworkRequired),
		CapabilitiesJson: marshalJSONString(a.Capabilities, "[]"),
		ConfigJson:       marshalJSONString(a.Config, "{}"),
		LastCheckedAt:    formatNullTime(a.LastCheckedAt),
		CreatedAt:        formatTime(now),
		UpdatedAt:        formatTime(now),
	})
	if err != nil {
		return domain.Agent{}, fmt.Errorf("upsert agent: %w", err)
	}
	return agentFromRow(row), nil
}

func (d *DB) GetAgent(ctx context.Context, id string) (domain.Agent, error) {
	row, err := d.Queries.GetAgent(ctx, id)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return domain.Agent{}, fmt.Errorf("%w: agent %s", domain.ErrNotFound, id)
		}
		return domain.Agent{}, fmt.Errorf("get agent: %w", err)
	}
	return agentFromRow(row), nil
}

func (d *DB) ListAgents(ctx context.Context) ([]domain.Agent, error) {
	rows, err := d.Queries.ListAgents(ctx)
	if err != nil {
		return nil, fmt.Errorf("list agents: %w", err)
	}
	out := make([]domain.Agent, len(rows))
	for i, r := range rows {
		out[i] = agentFromRow(r)
	}
	return out, nil
}

func agentFromRow(r sqlcgen.Agent) domain.Agent {
	return domain.Agent{
		ID:              r.ID,
		Name:            r.Name,
		AdapterType:     r.AdapterType,
		BinaryPath:      r.BinaryPath,
		Version:         r.Version,
		Available:       r.Available != 0,
		Healthy:         r.Healthy != 0,
		HealthDetail:    r.HealthDetail,
		NetworkRequired: r.NetworkRequired != 0,
		Capabilities:    unmarshalStringSlice(r.CapabilitiesJson),
		Config:          unmarshalStringMap(r.ConfigJson),
		LastCheckedAt:   parseNullTime(r.LastCheckedAt),
		CreatedAt:       parseTime(r.CreatedAt),
		UpdatedAt:       parseTime(r.UpdatedAt),
	}
}

func (d *DB) CreateWorkspace(ctx context.Context, ws domain.Workspace) (domain.Workspace, error) {
	now := time.Now().UTC()
	if ws.ID == "" {
		ws.ID = uuid.NewString()
	}
	if ws.Status == "" {
		ws.Status = "active"
	}
	row, err := d.Queries.CreateWorkspace(ctx, sqlcgen.CreateWorkspaceParams{
		ID:           ws.ID,
		ProjectID:    ws.ProjectID,
		RunID:        ws.RunID,
		RepoPath:     ws.RepoPath,
		WorktreePath: ws.WorktreePath,
		BranchName:   ws.BranchName,
		BaseCommit:   ws.BaseCommit,
		Status:       ws.Status,
		FilesChanged: int64(ws.FilesChanged),
		CreatedAt:    formatTime(now),
		UpdatedAt:    formatTime(now),
	})
	if err != nil {
		return domain.Workspace{}, fmt.Errorf("create workspace: %w", err)
	}
	return workspaceFromRow(row), nil
}

func (d *DB) GetWorkspaceByRun(ctx context.Context, runID string) (domain.Workspace, error) {
	row, err := d.Queries.GetWorkspaceByRun(ctx, runID)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return domain.Workspace{}, fmt.Errorf("%w: workspace for run %s", domain.ErrNotFound, runID)
		}
		return domain.Workspace{}, fmt.Errorf("get workspace by run: %w", err)
	}
	return workspaceFromRow(row), nil
}

func (d *DB) UpdateWorkspaceStatus(ctx context.Context, id, status string, filesChanged int) error {
	return d.Queries.UpdateWorkspaceStatus(ctx, sqlcgen.UpdateWorkspaceStatusParams{
		Status:       status,
		FilesChanged: int64(filesChanged),
		UpdatedAt:    formatTime(time.Now().UTC()),
		ID:           id,
	})
}

func workspaceFromRow(r sqlcgen.Workspace) domain.Workspace {
	return domain.Workspace{
		ID:           r.ID,
		ProjectID:    r.ProjectID,
		RunID:        r.RunID,
		RepoPath:     r.RepoPath,
		WorktreePath: r.WorktreePath,
		BranchName:   r.BranchName,
		BaseCommit:   r.BaseCommit,
		Status:       r.Status,
		FilesChanged: int(r.FilesChanged),
		CreatedAt:    parseTime(r.CreatedAt),
		UpdatedAt:    parseTime(r.UpdatedAt),
	}
}
