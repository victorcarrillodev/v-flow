package capability

import (
	"context"
	"fmt"

	"github.com/victorcarrillodev/v-flow/internal/domain"
	"github.com/victorcarrillodev/v-flow/internal/storage"
)

// ScanSummary reports the counts from a capability discovery scan.
type ScanSummary struct {
	ProjectID   string `json:"project_id"`
	Discovered  int    `json:"discovered"`
	Quarantined int    `json:"quarantined"`
}

// Registry manages capability discovery, SHA-256 quarantine, and trust approvals.
type Registry struct {
	db  *storage.DB
	bus domain.EventBus
}

// NewRegistry creates a CapabilityRegistry backed by SQLite.
func NewRegistry(db *storage.DB, bus domain.EventBus) *Registry {
	return &Registry{db: db, bus: bus}
}

// ScanProject discovers capabilities in repoPath and automatically quarantines any
// new capability or any capability whose SHA-256 hash changed (Constitution P5).
func (r *Registry) ScanProject(ctx context.Context, projectID, repoPath string) (ScanSummary, error) {
	items, err := Discover(projectID, repoPath)
	if err != nil {
		return ScanSummary{}, fmt.Errorf("discover capabilities: %w", err)
	}

	summary := ScanSummary{ProjectID: projectID, Discovered: len(items)}
	for _, item := range items {
		existing, getErr := r.db.GetCapability(ctx, item.ID)
		needsQuarantine := false
		if getErr != nil {
			// New capability -> quarantine.
			item.TrustStatus = domain.TrustQuarantined
			needsQuarantine = true
		} else if existing.ContentSHA256 != item.ContentSHA256 {
			// Modified capability -> re-quarantine and preserve previous hash for diff review.
			if item.Metadata == nil {
				item.Metadata = make(map[string]string)
			}
			item.Metadata["previous_sha256"] = existing.ContentSHA256
			item.TrustStatus = domain.TrustQuarantined
			needsQuarantine = true
		} else {
			item.TrustStatus = existing.TrustStatus
			item.Metadata = existing.Metadata
		}

		saved, err := r.db.UpsertCapability(ctx, item)
		if err != nil {
			return summary, err
		}
		if needsQuarantine {
			summary.Quarantined++
			app, err := r.db.CreateApproval(ctx, domain.Approval{
				ProjectID: projectID,
				GateType:  domain.GateCapabilityQuarantine,
				Status:    domain.ApprovalPending,
				RiskLevel: "medium",
				Reason:    fmt.Sprintf("new or modified %s %q requires trust approval", saved.Category, saved.Name),
				Payload: map[string]string{
					"capability_id":   saved.ID,
					"source_path":     saved.SourcePath,
					"content_sha256":  saved.ContentSHA256,
					"previous_sha256": saved.Metadata["previous_sha256"],
				},
			})
			if err == nil && r.bus != nil {
				_, _ = r.bus.Publish(ctx, domain.Event{
					ProjectID: projectID,
					Actor:     "system:capability_hub",
					Type:      "capability.quarantined",
					Payload:   map[string]string{"capability_id": saved.ID, "approval_id": app.ID, "name": saved.Name},
				})
			}
		}
	}

	return summary, nil
}

// SetTrust transitions a capability's trust status, resolves any matching pending quarantine
// approval, and logs an immutable audit entry.
func (r *Registry) SetTrust(ctx context.Context, capID string, status domain.TrustStatus, actor, approvalID, note string) (domain.Capability, error) {
	if actor == "" {
		actor = "user:local"
	}
	updated, err := r.db.UpdateCapabilityTrust(ctx, capID, status)
	if err != nil {
		return domain.Capability{}, err
	}
	// Resolve matching pending quarantine approvals so they do not stay orphaned.
	if pending, err := r.db.ListApprovals(ctx, string(domain.ApprovalPending)); err == nil {
		decisionStatus := domain.ApprovalApproved
		if status == domain.TrustBlocked {
			decisionStatus = domain.ApprovalRejected
		}
		for _, app := range pending {
			if app.GateType == domain.GateCapabilityQuarantine && app.Payload["capability_id"] == capID {
				_, _ = r.db.DecideApproval(ctx, app.ID, decisionStatus, actor, note, string(status))
				if approvalID == "" {
					approvalID = app.ID
				}
			}
		}
	}
	_, _ = r.db.InsertAuditLog(ctx, domain.AuditLog{
		ProjectID:      updated.ProjectID,
		Actor:          actor,
		Resource:       "capability:" + capID,
		Action:         "set_trust",
		PolicyDecision: string(status),
		ApprovalID:     approvalID,
		Result:         "ok",
		Detail:         note,
	})
	if r.bus != nil {
		_, _ = r.bus.Publish(ctx, domain.Event{
			ProjectID: updated.ProjectID,
			Actor:     actor,
			Type:      "capability.trust_updated",
			Payload:   map[string]string{"capability_id": capID, "trust_status": string(status)},
		})
	}
	return updated, nil
}
