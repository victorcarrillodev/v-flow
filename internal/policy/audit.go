package policy

import (
	"context"

	"github.com/victorcarrillodev/v-flow/internal/domain"
	"github.com/victorcarrillodev/v-flow/internal/logging"
)

// AuditStore persists and queries immutable audit trail records.
type AuditStore interface {
	InsertAuditLog(ctx context.Context, entry domain.AuditLog) (domain.AuditLog, error)
	ListAuditLogs(ctx context.Context, projectID string, limit int) ([]domain.AuditLog, error)
}

// AuditService records redacted, correlation-tagged immutable audit logs.
type AuditService struct {
	store    AuditStore
	redactor domain.SecretRedactor
}

// NewAuditService constructs an AuditService.
func NewAuditService(store AuditStore, redactor domain.SecretRedactor) *AuditService {
	return &AuditService{store: store, redactor: redactor}
}

// Record persists an immutable audit entry with correlation_id and secret redaction.
func (a *AuditService) Record(ctx context.Context, entry domain.AuditLog) (domain.AuditLog, error) {
	if entry.CorrelationID == "" {
		entry.CorrelationID = logging.CorrelationIDFromContext(ctx)
	}
	if a.redactor != nil {
		entry.Detail = a.redactor.Redact(entry.Detail)
		entry.Resource = a.redactor.Redact(entry.Resource)
	}
	return a.store.InsertAuditLog(ctx, entry)
}

// List returns audit entries filtered optionally by projectID.
func (a *AuditService) List(ctx context.Context, projectID string, limit int) ([]domain.AuditLog, error) {
	return a.store.ListAuditLogs(ctx, projectID, limit)
}
