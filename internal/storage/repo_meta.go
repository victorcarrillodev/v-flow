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

func (d *DB) CreateApproval(ctx context.Context, a domain.Approval) (domain.Approval, error) {
	now := time.Now().UTC()
	if a.ID == "" {
		a.ID = uuid.NewString()
	}
	if a.Status == "" {
		a.Status = domain.ApprovalPending
	}
	if a.RiskLevel == "" {
		a.RiskLevel = "medium"
	}
	row, err := d.Queries.CreateApproval(ctx, sqlcgen.CreateApprovalParams{
		ID:           a.ID,
		ProjectID:    a.ProjectID,
		ExecutionID:  a.ExecutionID,
		TaskID:       a.TaskID,
		RunID:        a.RunID,
		GateType:     string(a.GateType),
		Status:       string(a.Status),
		RiskLevel:    a.RiskLevel,
		Reason:       a.Reason,
		PayloadJson:  marshalJSONString(a.Payload, "{}"),
		DecisionBy:   a.DecisionBy,
		DecisionNote: a.DecisionNote,
		ChosenOption: a.ChosenOption,
		DecidedAt:    formatNullTime(a.DecidedAt),
		CreatedAt:    formatTime(now),
		UpdatedAt:    formatTime(now),
	})
	if err != nil {
		return domain.Approval{}, fmt.Errorf("create approval: %w", err)
	}
	return approvalFromRow(row), nil
}

func (d *DB) GetApproval(ctx context.Context, id string) (domain.Approval, error) {
	row, err := d.Queries.GetApproval(ctx, id)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return domain.Approval{}, fmt.Errorf("%w: approval %s", domain.ErrNotFound, id)
		}
		return domain.Approval{}, fmt.Errorf("get approval: %w", err)
	}
	return approvalFromRow(row), nil
}

func (d *DB) ListApprovals(ctx context.Context, status string) ([]domain.Approval, error) {
	rows, err := d.Queries.ListApprovals(ctx, sqlcgen.ListApprovalsParams{
		Column1: status,
		Status:  status,
	})
	if err != nil {
		return nil, fmt.Errorf("list approvals: %w", err)
	}
	out := make([]domain.Approval, len(rows))
	for i, r := range rows {
		out[i] = approvalFromRow(r)
	}
	return out, nil
}

func (d *DB) DecideApproval(ctx context.Context, id string, status domain.ApprovalStatus, actor, note, chosenOption string) (domain.Approval, error) {
	now := time.Now().UTC()
	if err := d.Queries.DecideApproval(ctx, sqlcgen.DecideApprovalParams{
		Status:       string(status),
		DecisionBy:   actor,
		DecisionNote: note,
		ChosenOption: chosenOption,
		DecidedAt:    formatNullTime(&now),
		UpdatedAt:    formatTime(now),
		ID:           id,
	}); err != nil {
		return domain.Approval{}, fmt.Errorf("decide approval: %w", err)
	}
	return d.GetApproval(ctx, id)
}

// DecidePendingApproval atomically decides an approval only while it is still pending.
// It returns domain.ErrConflict when the approval was already decided (single-use gate).
func (d *DB) DecidePendingApproval(ctx context.Context, id string, status domain.ApprovalStatus, actor, note, chosenOption string) (domain.Approval, error) {
	now := time.Now().UTC()
	n, err := d.Queries.DecidePendingApproval(ctx, sqlcgen.DecidePendingApprovalParams{
		Status:       string(status),
		DecisionBy:   actor,
		DecisionNote: note,
		ChosenOption: chosenOption,
		DecidedAt:    formatNullTime(&now),
		UpdatedAt:    formatTime(now),
		ID:           id,
	})
	if err != nil {
		return domain.Approval{}, fmt.Errorf("decide pending approval: %w", err)
	}
	if n == 0 {
		return domain.Approval{}, fmt.Errorf("%w: approval %s is not pending", domain.ErrConflict, id)
	}
	return d.GetApproval(ctx, id)
}

func approvalFromRow(r sqlcgen.Approval) domain.Approval {
	return domain.Approval{
		ID:           r.ID,
		ProjectID:    r.ProjectID,
		ExecutionID:  r.ExecutionID,
		TaskID:       r.TaskID,
		RunID:        r.RunID,
		GateType:     domain.ApprovalGateType(r.GateType),
		Status:       domain.ApprovalStatus(r.Status),
		RiskLevel:    r.RiskLevel,
		Reason:       r.Reason,
		Payload:      unmarshalStringMap(r.PayloadJson),
		DecisionBy:   r.DecisionBy,
		DecisionNote: r.DecisionNote,
		ChosenOption: r.ChosenOption,
		DecidedAt:    parseNullTime(r.DecidedAt),
		CreatedAt:    parseTime(r.CreatedAt),
		UpdatedAt:    parseTime(r.UpdatedAt),
	}
}

func (d *DB) InsertEvent(ctx context.Context, evt domain.Event) (domain.Event, error) {
	if evt.ID == "" {
		evt.ID = uuid.NewString()
	}
	if evt.Timestamp.IsZero() {
		evt.Timestamp = time.Now().UTC()
	}
	row, err := d.Queries.InsertEvent(ctx, sqlcgen.InsertEventParams{
		ID:            evt.ID,
		Timestamp:     formatTime(evt.Timestamp),
		ProjectID:     evt.ProjectID,
		ExecutionID:   evt.ExecutionID,
		TaskID:        evt.TaskID,
		RunID:         evt.RunID,
		Actor:         evt.Actor,
		Type:          evt.Type,
		PayloadJson:   marshalJSONString(evt.Payload, "{}"),
		CorrelationID: evt.CorrelationID,
	})
	if err != nil {
		return domain.Event{}, fmt.Errorf("insert event: %w", err)
	}
	return eventFromRow(row), nil
}

func (d *DB) ListEventsAfterSeq(ctx context.Context, afterSeq int64, limit int) ([]domain.Event, error) {
	if limit <= 0 {
		limit = 200
	}
	rows, err := d.Queries.ListEventsAfterSeq(ctx, sqlcgen.ListEventsAfterSeqParams{
		Seq:   afterSeq,
		Limit: int64(limit),
	})
	if err != nil {
		return nil, fmt.Errorf("list events after seq: %w", err)
	}
	out := make([]domain.Event, len(rows))
	for i, r := range rows {
		out[i] = eventFromRow(r)
	}
	return out, nil
}

// ListRecentEvents returns the most recent limit events ordered oldest-to-newest.
func (d *DB) ListRecentEvents(ctx context.Context, limit int) ([]domain.Event, error) {
	if limit <= 0 {
		limit = 250
	}
	rows, err := d.Queries.ListRecentEvents(ctx, int64(limit))
	if err != nil {
		return nil, fmt.Errorf("list recent events: %w", err)
	}
	out := make([]domain.Event, len(rows))
	for i, r := range rows {
		out[i] = eventFromRow(r)
	}
	return out, nil
}

func eventFromRow(r sqlcgen.Event) domain.Event {
	return domain.Event{
		Seq:           r.Seq,
		ID:            r.ID,
		Timestamp:     parseTime(r.Timestamp),
		ProjectID:     r.ProjectID,
		ExecutionID:   r.ExecutionID,
		TaskID:        r.TaskID,
		RunID:         r.RunID,
		Actor:         r.Actor,
		Type:          r.Type,
		Payload:       unmarshalStringMap(r.PayloadJson),
		CorrelationID: r.CorrelationID,
	}
}

func (d *DB) InsertAuditLog(ctx context.Context, entry domain.AuditLog) (domain.AuditLog, error) {
	if entry.ID == "" {
		entry.ID = uuid.NewString()
	}
	now := time.Now().UTC()
	row, err := d.Queries.InsertAuditLog(ctx, sqlcgen.InsertAuditLogParams{
		ID:             entry.ID,
		ProjectID:      entry.ProjectID,
		Actor:          entry.Actor,
		Resource:       entry.Resource,
		Action:         entry.Action,
		PolicyDecision: entry.PolicyDecision,
		ApprovalID:     entry.ApprovalID,
		Result:         entry.Result,
		Detail:         entry.Detail,
		CorrelationID:  entry.CorrelationID,
		CreatedAt:      formatTime(now),
	})
	if err != nil {
		return domain.AuditLog{}, fmt.Errorf("insert audit log: %w", err)
	}
	return auditFromRow(row), nil
}

func (d *DB) ListAuditLogs(ctx context.Context, projectID string, limit int) ([]domain.AuditLog, error) {
	if limit <= 0 {
		limit = 100
	}
	rows, err := d.Queries.ListAuditLogs(ctx, sqlcgen.ListAuditLogsParams{
		Column1:   projectID,
		ProjectID: projectID,
		Limit:     int64(limit),
	})
	if err != nil {
		return nil, fmt.Errorf("list audit logs: %w", err)
	}
	out := make([]domain.AuditLog, len(rows))
	for i, r := range rows {
		out[i] = auditFromRow(r)
	}
	return out, nil
}

// ListAuditLogsFiltered queries audit entries with optional project, actor, action, and run_id filters.
func (d *DB) ListAuditLogsFiltered(ctx context.Context, projectID, runID, actor, action string, limit int) ([]domain.AuditLog, error) {
	if limit <= 0 {
		limit = 100
	}
	rows, err := d.Queries.ListAuditLogsFiltered(ctx, sqlcgen.ListAuditLogsFilteredParams{
		Column1:   projectID,
		ProjectID: projectID,
		Column3:   actor,
		Column4:   sql.NullString{String: actor, Valid: actor != ""},
		Column5:   action,
		Column6:   sql.NullString{String: action, Valid: action != ""},
		Column7:   runID,
		Column8:   sql.NullString{String: runID, Valid: runID != ""},
		Column9:   sql.NullString{String: runID, Valid: runID != ""},
		Limit:     int64(limit),
	})
	if err != nil {
		return nil, fmt.Errorf("list filtered audit logs: %w", err)
	}
	out := make([]domain.AuditLog, len(rows))
	for i, r := range rows {
		out[i] = auditFromRow(r)
	}
	return out, nil
}

func auditFromRow(r sqlcgen.AuditLog) domain.AuditLog {
	return domain.AuditLog{
		ID:             r.ID,
		ProjectID:      r.ProjectID,
		Actor:          r.Actor,
		Resource:       r.Resource,
		Action:         r.Action,
		PolicyDecision: r.PolicyDecision,
		ApprovalID:     r.ApprovalID,
		Result:         r.Result,
		Detail:         r.Detail,
		CorrelationID:  r.CorrelationID,
		CreatedAt:      parseTime(r.CreatedAt),
	}
}

func (d *DB) InsertVerificationReport(ctx context.Context, rep domain.VerificationReport) (domain.VerificationReport, error) {
	if rep.ID == "" {
		rep.ID = uuid.NewString()
	}
	now := time.Now().UTC()
	row, err := d.Queries.InsertVerificationReport(ctx, sqlcgen.InsertVerificationReportParams{
		ID:          rep.ID,
		ProjectID:   rep.ProjectID,
		RunID:       rep.RunID,
		TaskID:      rep.TaskID,
		Status:      rep.Status,
		ChecksJson:  marshalJSONString(rep.Checks, "[]"),
		Summary:     rep.Summary,
		ArtifactSha: rep.ArtifactSHA,
		CreatedAt:   formatTime(now),
	})
	if err != nil {
		return domain.VerificationReport{}, fmt.Errorf("insert verification report: %w", err)
	}
	return verificationFromRow(row), nil
}

func verificationFromRow(r sqlcgen.VerificationReport) domain.VerificationReport {
	var checks []domain.VerificationCheck
	_ = json.Unmarshal([]byte(r.ChecksJson), &checks)
	return domain.VerificationReport{
		ID:          r.ID,
		ProjectID:   r.ProjectID,
		RunID:       r.RunID,
		TaskID:      r.TaskID,
		Status:      r.Status,
		Checks:      checks,
		Summary:     r.Summary,
		ArtifactSHA: r.ArtifactSha,
		CreatedAt:   parseTime(r.CreatedAt),
	}
}
