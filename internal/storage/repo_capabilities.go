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

func (d *DB) UpsertCapability(ctx context.Context, c domain.Capability) (domain.Capability, error) {
	now := time.Now().UTC()
	if c.ID == "" {
		c.ID = uuid.NewString()
	}
	if c.TrustStatus == "" {
		c.TrustStatus = domain.TrustQuarantined
	}
	row, err := d.Queries.UpsertCapability(ctx, sqlcgen.UpsertCapabilityParams{
		ID:              c.ID,
		ProjectID:       c.ProjectID,
		Name:            c.Name,
		Category:        c.Category,
		Scope:           c.Scope,
		Ecosystem:       c.Ecosystem,
		SourcePath:      c.SourcePath,
		ContentSha256:   c.ContentSHA256,
		TrustStatus:     string(c.TrustStatus),
		PermissionsJson: marshalJSONString(c.Permissions, "[]"),
		MetadataJson:    marshalJSONString(c.Metadata, "{}"),
		CreatedAt:       formatTime(now),
		UpdatedAt:       formatTime(now),
	})
	if err != nil {
		return domain.Capability{}, fmt.Errorf("upsert capability: %w", err)
	}
	return capabilityFromRow(row), nil
}

func (d *DB) GetCapability(ctx context.Context, id string) (domain.Capability, error) {
	row, err := d.Queries.GetCapability(ctx, id)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return domain.Capability{}, fmt.Errorf("%w: capability %s", domain.ErrNotFound, id)
		}
		return domain.Capability{}, fmt.Errorf("get capability: %w", err)
	}
	return capabilityFromRow(row), nil
}

func (d *DB) ListCapabilities(ctx context.Context, projectID string) ([]domain.Capability, error) {
	rows, err := d.Queries.ListCapabilities(ctx, sqlcgen.ListCapabilitiesParams{
		Column1:   projectID,
		ProjectID: projectID,
	})
	if err != nil {
		return nil, fmt.Errorf("list capabilities: %w", err)
	}
	out := make([]domain.Capability, len(rows))
	for i, r := range rows {
		out[i] = capabilityFromRow(r)
	}
	return out, nil
}

func (d *DB) UpdateCapabilityTrust(ctx context.Context, id string, status domain.TrustStatus) (domain.Capability, error) {
	if _, err := d.GetCapability(ctx, id); err != nil {
		return domain.Capability{}, err
	}
	if err := d.Queries.UpdateCapabilityTrust(ctx, sqlcgen.UpdateCapabilityTrustParams{
		TrustStatus: string(status),
		UpdatedAt:   formatTime(time.Now().UTC()),
		ID:          id,
	}); err != nil {
		return domain.Capability{}, fmt.Errorf("update capability trust: %w", err)
	}
	return d.GetCapability(ctx, id)
}

func (d *DB) CreateCapabilityBinding(ctx context.Context, b domain.CapabilityBinding) (domain.CapabilityBinding, error) {
	if b.ID == "" {
		b.ID = uuid.NewString()
	}
	row, err := d.Queries.CreateCapabilityBinding(ctx, sqlcgen.CreateCapabilityBindingParams{
		ID:           b.ID,
		CapabilityID: b.CapabilityID,
		TargetType:   b.TargetType,
		TargetID:     b.TargetID,
		Enabled:      boolToInt64(b.Enabled),
		CreatedAt:    formatTime(time.Now().UTC()),
	})
	if err != nil {
		return domain.CapabilityBinding{}, fmt.Errorf("create capability binding: %w", err)
	}
	return domain.CapabilityBinding{
		ID:           row.ID,
		CapabilityID: row.CapabilityID,
		TargetType:   row.TargetType,
		TargetID:     row.TargetID,
		Enabled:      row.Enabled != 0,
		CreatedAt:    parseTime(row.CreatedAt),
	}, nil
}

func (d *DB) ListCapabilityBindings(ctx context.Context, capID string) ([]domain.CapabilityBinding, error) {
	rows, err := d.Queries.ListCapabilityBindings(ctx, capID)
	if err != nil {
		return nil, fmt.Errorf("list capability bindings: %w", err)
	}
	out := make([]domain.CapabilityBinding, len(rows))
	for i, r := range rows {
		out[i] = domain.CapabilityBinding{
			ID:           r.ID,
			CapabilityID: r.CapabilityID,
			TargetType:   r.TargetType,
			TargetID:     r.TargetID,
			Enabled:      r.Enabled != 0,
			CreatedAt:    parseTime(r.CreatedAt),
		}
	}
	return out, nil
}

func capabilityFromRow(r sqlcgen.Capability) domain.Capability {
	return domain.Capability{
		ID:            r.ID,
		ProjectID:     r.ProjectID,
		Name:          r.Name,
		Category:      r.Category,
		Scope:         r.Scope,
		Ecosystem:     r.Ecosystem,
		SourcePath:    r.SourcePath,
		ContentSHA256: r.ContentSha256,
		TrustStatus:   domain.TrustStatus(r.TrustStatus),
		Permissions:   unmarshalStringSlice(r.PermissionsJson),
		Metadata:      unmarshalStringMap(r.MetadataJson),
		CreatedAt:     parseTime(r.CreatedAt),
		UpdatedAt:     parseTime(r.UpdatedAt),
	}
}

func (d *DB) UpsertPolicy(ctx context.Context, p domain.Policy) (domain.Policy, error) {
	now := time.Now().UTC()
	if p.ID == "" {
		p.ID = uuid.NewString()
	}
	if p.AutonomyMode == "" {
		p.AutonomyMode = domain.AutonomySupervised
	}
	row, err := d.Queries.UpsertPolicy(ctx, sqlcgen.UpsertPolicyParams{
		ID:           p.ID,
		Scope:        p.Scope,
		TargetID:     p.TargetID,
		Name:         p.Name,
		AutonomyMode: string(p.AutonomyMode),
		RulesJson:    defaultString(p.RulesJSON, "{}"),
		CreatedAt:    formatTime(now),
		UpdatedAt:    formatTime(now),
	})
	if err != nil {
		return domain.Policy{}, fmt.Errorf("upsert policy: %w", err)
	}
	return domain.Policy{
		ID:           row.ID,
		Scope:        row.Scope,
		TargetID:     row.TargetID,
		Name:         row.Name,
		AutonomyMode: domain.AutonomyMode(row.AutonomyMode),
		RulesJSON:    row.RulesJson,
		CreatedAt:    parseTime(row.CreatedAt),
		UpdatedAt:    parseTime(row.UpdatedAt),
	}, nil
}

func (d *DB) ListPolicies(ctx context.Context) ([]domain.Policy, error) {
	rows, err := d.Queries.ListPolicies(ctx)
	if err != nil {
		return nil, fmt.Errorf("list policies: %w", err)
	}
	out := make([]domain.Policy, len(rows))
	for i, r := range rows {
		out[i] = domain.Policy{
			ID:           r.ID,
			Scope:        r.Scope,
			TargetID:     r.TargetID,
			Name:         r.Name,
			AutonomyMode: domain.AutonomyMode(r.AutonomyMode),
			RulesJSON:    r.RulesJson,
			CreatedAt:    parseTime(r.CreatedAt),
			UpdatedAt:    parseTime(r.UpdatedAt),
		}
	}
	return out, nil
}

func (d *DB) GetVerificationReportByRun(ctx context.Context, runID string) (domain.VerificationReport, error) {
	row, err := d.Queries.GetVerificationReportByRun(ctx, runID)
	if err != nil {
		if errors.Is(err, sql.ErrNoRows) {
			return domain.VerificationReport{}, fmt.Errorf("%w: verification report for run %s", domain.ErrNotFound, runID)
		}
		return domain.VerificationReport{}, fmt.Errorf("get verification report: %w", err)
	}
	return verificationFromRow(row), nil
}
