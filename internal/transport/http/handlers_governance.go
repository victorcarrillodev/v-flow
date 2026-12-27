package httpapi

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"github.com/victorcarrillodev/v-flow/internal/domain"
	"github.com/victorcarrillodev/v-flow/internal/transport/http/gen"
)

func (s *Server) GetProjectStatus(ctx context.Context, req gen.GetProjectStatusRequestObject) (gen.GetProjectStatusResponseObject, error) {
	if s.hooks.GetProjectStatus == nil {
		return gen.GetProjectStatus404JSONResponse{Code: "not_configured", Message: "project status hook not wired"}, nil
	}
	st, err := s.hooks.GetProjectStatus(ctx, req.Id)
	if err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			return gen.GetProjectStatus404JSONResponse{Code: "not_found", Message: err.Error()}, nil
		}
		return nil, err
	}
	return gen.GetProjectStatus200JSONResponse(st), nil
}

func (s *Server) ListCapabilities(ctx context.Context, req gen.ListCapabilitiesRequestObject) (gen.ListCapabilitiesResponseObject, error) {
	caps, err := s.db.ListCapabilities(ctx, ptrVal(req.Params.ProjectId))
	if err != nil {
		return nil, err
	}
	out := make(gen.ListCapabilities200JSONResponse, len(caps))
	for i, c := range caps {
		out[i] = toAPICapability(c)
	}
	return out, nil
}

func (s *Server) TriggerDiscoveryScan(ctx context.Context, req gen.TriggerDiscoveryScanRequestObject) (gen.TriggerDiscoveryScanResponseObject, error) {
	if req.Body == nil || strings.TrimSpace(req.Body.ProjectId) == "" {
		return nil, fmt.Errorf("%w: project_id is required", domain.ErrValidation)
	}
	if s.hooks.ScanCapabilities == nil {
		return gen.TriggerDiscoveryScan200JSONResponse{ProjectId: req.Body.ProjectId}, nil
	}
	discovered, quarantined, err := s.hooks.ScanCapabilities(ctx, req.Body.ProjectId)
	if err != nil {
		return nil, err
	}
	return gen.TriggerDiscoveryScan200JSONResponse{
		ProjectId:   req.Body.ProjectId,
		Discovered:  discovered,
		Quarantined: quarantined,
	}, nil
}

func (s *Server) TrustCapability(ctx context.Context, req gen.TrustCapabilityRequestObject) (gen.TrustCapabilityResponseObject, error) {
	if req.Body == nil {
		return gen.TrustCapability400JSONResponse{Code: "validation_error", Message: "request body required"}, nil
	}
	status := domain.TrustStatus(req.Body.TrustStatus)
	switch status {
	case domain.TrustTrusted, domain.TrustBlocked, domain.TrustQuarantined:
	default:
		return gen.TrustCapability400JSONResponse{Code: "validation_error", Message: "trust_status must be trusted, blocked, or quarantined"}, nil
	}
	var updated domain.Capability
	var err error
	if s.hooks.TrustCapability != nil {
		updated, err = s.hooks.TrustCapability(ctx, req.Id, status, ptrVal(req.Body.Actor), ptrVal(req.Body.ApprovalId), ptrVal(req.Body.Note))
	} else {
		updated, err = s.db.UpdateCapabilityTrust(ctx, req.Id, status)
	}
	if err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			return gen.TrustCapability404JSONResponse{Code: "not_found", Message: err.Error()}, nil
		}
		return gen.TrustCapability400JSONResponse{Code: "trust_failed", Message: err.Error()}, nil
	}
	return gen.TrustCapability200JSONResponse(toAPICapability(updated)), nil
}

func (s *Server) ListCapabilityBindings(ctx context.Context, req gen.ListCapabilityBindingsRequestObject) (gen.ListCapabilityBindingsResponseObject, error) {
	bindings, err := s.db.ListCapabilityBindings(ctx, req.Id)
	if err != nil {
		return nil, err
	}
	out := make(gen.ListCapabilityBindings200JSONResponse, len(bindings))
	for i, b := range bindings {
		out[i] = gen.CapabilityBinding{
			Id:           b.ID,
			CapabilityId: b.CapabilityID,
			TargetType:   b.TargetType,
			TargetId:     b.TargetID,
			Enabled:      b.Enabled,
		}
	}
	return out, nil
}

func (s *Server) CreateCapabilityBinding(ctx context.Context, req gen.CreateCapabilityBindingRequestObject) (gen.CreateCapabilityBindingResponseObject, error) {
	if req.Body == nil || strings.TrimSpace(req.Body.TargetType) == "" || strings.TrimSpace(req.Body.TargetId) == "" {
		return nil, fmt.Errorf("%w: target_type and target_id are required", domain.ErrValidation)
	}
	capItem, err := s.db.GetCapability(ctx, req.Id)
	if err != nil {
		return nil, err
	}
	if capItem.TrustStatus != domain.TrustTrusted {
		return gen.CreateCapabilityBinding403JSONResponse{Code: "quarantined", Message: "cannot bind untrusted or quarantined capability"}, nil
	}
	enabled := true
	if req.Body.Enabled != nil {
		enabled = *req.Body.Enabled
	}
	b, err := s.db.CreateCapabilityBinding(ctx, domain.CapabilityBinding{
		CapabilityID: req.Id,
		TargetType:   req.Body.TargetType,
		TargetID:     req.Body.TargetId,
		Enabled:      enabled,
	})
	if err != nil {
		return nil, err
	}
	return gen.CreateCapabilityBinding201JSONResponse{
		Id:           b.ID,
		CapabilityId: b.CapabilityID,
		TargetType:   b.TargetType,
		TargetId:     b.TargetID,
		Enabled:      b.Enabled,
	}, nil
}

func (s *Server) GetRunReport(ctx context.Context, req gen.GetRunReportRequestObject) (gen.GetRunReportResponseObject, error) {
	rep, err := s.db.GetVerificationReportByRun(ctx, req.Id)
	if err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			return gen.GetRunReport404JSONResponse{Code: "not_found", Message: err.Error()}, nil
		}
		return nil, err
	}
	return gen.GetRunReport200JSONResponse(toAPIVerificationReport(rep)), nil
}

func (s *Server) VerifyRun(ctx context.Context, req gen.VerifyRunRequestObject) (gen.VerifyRunResponseObject, error) {
	if s.hooks.VerifyRun == nil {
		return gen.VerifyRun404JSONResponse{Code: "not_configured", Message: "verification engine not wired"}, nil
	}
	rep, err := s.hooks.VerifyRun(ctx, req.Id)
	if err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			return gen.VerifyRun404JSONResponse{Code: "not_found", Message: err.Error()}, nil
		}
		return nil, err
	}
	return gen.VerifyRun200JSONResponse(toAPIVerificationReport(rep)), nil
}

func (s *Server) ListPolicies(ctx context.Context, _ gen.ListPoliciesRequestObject) (gen.ListPoliciesResponseObject, error) {
	pols, err := s.db.ListPolicies(ctx)
	if err != nil {
		return nil, err
	}
	out := make(gen.ListPolicies200JSONResponse, len(pols))
	for i, p := range pols {
		out[i] = gen.Policy{
			Id:           p.ID,
			Scope:        p.Scope,
			TargetId:     optStr(p.TargetID),
			Name:         p.Name,
			AutonomyMode: string(p.AutonomyMode),
			RulesJson:    p.RulesJSON,
		}
	}
	return out, nil
}

func (s *Server) UpsertPolicy(ctx context.Context, req gen.UpsertPolicyRequestObject) (gen.UpsertPolicyResponseObject, error) {
	if req.Body == nil || req.Body.Scope == "" || req.Body.Name == "" {
		return gen.UpsertPolicy400JSONResponse{ErrorResponseJSONResponse: errPayload("validation_error", "scope, name, and autonomy_mode are required")}, nil
	}
	switch req.Body.Scope {
	case "global", "project", "agent", "task", "workflow":
	default:
		return gen.UpsertPolicy400JSONResponse{ErrorResponseJSONResponse: errPayload("validation_error", "scope must be global, project, agent, task, or workflow")}, nil
	}
	switch domain.AutonomyMode(req.Body.AutonomyMode) {
	case domain.AutonomyManual, domain.AutonomySupervised, domain.AutonomyAutoLimited:
	default:
		return gen.UpsertPolicy400JSONResponse{ErrorResponseJSONResponse: errPayload("validation_error", "autonomy_mode must be manual, supervised, or auto_limited")}, nil
	}
	rulesJSON := ptrVal(req.Body.RulesJson)
	if strings.TrimSpace(rulesJSON) != "" && !json.Valid([]byte(rulesJSON)) {
		return gen.UpsertPolicy400JSONResponse{ErrorResponseJSONResponse: errPayload("validation_error", "rules_json must be valid JSON")}, nil
	}
	p, err := s.db.UpsertPolicy(ctx, domain.Policy{
		ID:           ptrVal(req.Body.Id),
		Scope:        req.Body.Scope,
		TargetID:     ptrVal(req.Body.TargetId),
		Name:         req.Body.Name,
		AutonomyMode: domain.AutonomyMode(req.Body.AutonomyMode),
		RulesJSON:    rulesJSON,
	})
	if err != nil {
		return nil, err
	}
	auditProjID := ""
	if p.Scope == "project" {
		auditProjID = p.TargetID
	}
	s.recordAudit(ctx, auditProjID, "user:local", "policy:"+p.ID, "upsert_policy", string(p.AutonomyMode), "ok", p.Name)
	return gen.UpsertPolicy200JSONResponse{
		Id:           p.ID,
		Scope:        p.Scope,
		TargetId:     optStr(p.TargetID),
		Name:         p.Name,
		AutonomyMode: string(p.AutonomyMode),
		RulesJson:    p.RulesJSON,
	}, nil
}

func toAPICapability(c domain.Capability) gen.Capability {
	var perms *[]string
	if len(c.Permissions) > 0 {
		p := c.Permissions
		perms = &p
	}
	return gen.Capability{
		Id:             c.ID,
		ProjectId:      optStr(c.ProjectID),
		Name:           c.Name,
		Category:       c.Category,
		Scope:          c.Scope,
		Ecosystem:      c.Ecosystem,
		SourcePath:     c.SourcePath,
		ContentSha256:  c.ContentSHA256,
		TrustStatus:    string(c.TrustStatus),
		PreviousSha256: optStr(c.Metadata["previous_sha256"]),
		Permissions:    perms,
	}
}

func toAPIVerificationReport(r domain.VerificationReport) gen.VerificationReport {
	checks := make([]gen.VerificationCheck, len(r.Checks))
	for i, ch := range r.Checks {
		checks[i] = gen.VerificationCheck{
			Level:      ch.Level,
			Name:       ch.Name,
			Command:    ch.Command,
			ExitCode:   ch.ExitCode,
			Passed:     ch.Passed,
			DurationMs: int(ch.DurationMs),
			LogSummary: optStr(ch.LogSummary),
		}
	}
	return gen.VerificationReport{
		Id:          r.ID,
		ProjectId:   r.ProjectID,
		RunId:       r.RunID,
		TaskId:      r.TaskID,
		Status:      r.Status,
		Checks:      checks,
		Summary:     r.Summary,
		ArtifactSha: optStr(r.ArtifactSHA),
		CreatedAt:   &r.CreatedAt,
	}
}
