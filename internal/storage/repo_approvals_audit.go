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
