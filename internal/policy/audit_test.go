package policy_test

import (
	"context"
	"strings"
	"testing"

	"github.com/victorcarrillodev/v-flow/internal/domain"
	"github.com/victorcarrillodev/v-flow/internal/logging"
	"github.com/victorcarrillodev/v-flow/internal/policy"
)

type fakeAuditStore struct {
	inserted  []domain.AuditLog
	listedFor string
	listLimit int
}

func (f *fakeAuditStore) InsertAuditLog(_ context.Context, e domain.AuditLog) (domain.AuditLog, error) {
	f.inserted = append(f.inserted, e)
	return e, nil
}

func (f *fakeAuditStore) ListAuditLogs(_ context.Context, projectID string, limit int) ([]domain.AuditLog, error) {
	f.listedFor, f.listLimit = projectID, limit
	return f.inserted, nil
}

type maskRedactor struct{}

func (maskRedactor) Redact(s string) string { return strings.ReplaceAll(s, "sk-secret", "[REDACTED]") }

func TestAuditService_RecordRedactsAndTagsCorrelation(t *testing.T) {
	store := &fakeAuditStore{}
	svc := policy.NewAuditService(store, maskRedactor{})
	ctx := logging.WithCorrelationID(context.Background(), "corr-123")

	got, err := svc.Record(ctx, domain.AuditLog{
		Action:   "mcp_invoke",
		Resource: "tool?token=sk-secret",
		Detail:   "used sk-secret",
	})
	if err != nil {
		t.Fatalf("record: %v", err)
	}
	if got.CorrelationID != "corr-123" {
		t.Fatalf("expected correlation id from context, got %q", got.CorrelationID)
	}
	if strings.Contains(got.Detail, "sk-secret") || strings.Contains(got.Resource, "sk-secret") {
		t.Fatalf("secret leaked into audit log: %+v", got)
	}
}

func TestAuditService_RecordKeepsExplicitCorrelationAndToleratesNilRedactor(t *testing.T) {
	store := &fakeAuditStore{}
	svc := policy.NewAuditService(store, nil)
	ctx := logging.WithCorrelationID(context.Background(), "from-ctx")

	got, err := svc.Record(ctx, domain.AuditLog{Action: "integrate", CorrelationID: "explicit", Detail: "d"})
	if err != nil {
		t.Fatalf("record: %v", err)
	}
	if got.CorrelationID != "explicit" || got.Detail != "d" {
		t.Fatalf("unexpected entry: %+v", got)
	}
}

func TestAuditService_ListDelegatesFilters(t *testing.T) {
	store := &fakeAuditStore{}
	svc := policy.NewAuditService(store, nil)
	if _, err := svc.List(context.Background(), "proj-1", 25); err != nil {
		t.Fatalf("list: %v", err)
	}
	if store.listedFor != "proj-1" || store.listLimit != 25 {
		t.Fatalf("filters not forwarded: project=%q limit=%d", store.listedFor, store.listLimit)
	}
}
