package httpapi

import (
	"github.com/victorcarrillodev/v-flow/internal/domain"
	"github.com/victorcarrillodev/v-flow/internal/transport/http/gen"
)

func errPayload(code, msg string) gen.ErrorResponseJSONResponse {
	return gen.ErrorResponseJSONResponse{Code: code, Message: msg}
}

func ptrVal(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}

func ptrIntVal(i *int) int {
	if i == nil {
		return 0
	}
	return *i
}

func optStr(s string) *string {
	if s == "" {
		return nil
	}
	return &s
}

func toAPIProject(p domain.Project) gen.Project {
	stack := p.DetectedStack
	return gen.Project{
		Id:            p.ID,
		Name:          p.Name,
		RepoPath:      p.RepoPath,
		DefaultBranch: p.DefaultBranch,
		DetectedStack: &stack,
		CreatedAt:     p.CreatedAt,
		UpdatedAt:     p.UpdatedAt,
	}
}

func toAPIAgent(a domain.Agent) gen.Agent {
	caps := a.Capabilities
	var cfg *map[string]string
	if len(a.Config) > 0 {
		c := a.Config
		cfg = &c
	}
	return gen.Agent{
		Id:              a.ID,
		Name:            a.Name,
		AdapterType:     a.AdapterType,
		BinaryPath:      optStr(a.BinaryPath),
		Version:         optStr(a.Version),
		Available:       a.Available,
		Healthy:         a.Healthy,
		HealthDetail:    optStr(a.HealthDetail),
		NetworkRequired: a.NetworkRequired,
		Capabilities:    &caps,
		Config:          cfg,
	}
}

func toAPIWorkflow(wf domain.Workflow) gen.Workflow {
	return gen.Workflow{
		Id:             wf.ID,
		ProjectId:      wf.ProjectID,
		Name:           wf.Name,
		Description:    optStr(wf.Description),
		SchemaVersion:  wf.SchemaVersion,
		DefinitionYaml: wf.DefinitionYAML,
		Version:        wf.Version,
		CreatedAt:      wf.CreatedAt,
		UpdatedAt:      wf.UpdatedAt,
	}
}

func toAPIExecution(ex domain.Execution) gen.Execution {
	return gen.Execution{
		Id:         ex.ID,
		ProjectId:  ex.ProjectID,
		WorkflowId: optStr(ex.WorkflowID),
		Name:       ex.Name,
		Status:     string(ex.Status),
		ErrorMsg:   optStr(ex.ErrorMsg),
		CreatedAt:  ex.CreatedAt,
		UpdatedAt:  ex.UpdatedAt,
	}
}

func toAPITask(t domain.Task) gen.Task {
	return gen.Task{
		Id:              t.ID,
		ProjectId:       t.ProjectID,
		ExecutionId:     t.ExecutionID,
		Key:             t.Key,
		Title:           t.Title,
		Description:     optStr(t.Description),
		Prompt:          optStr(t.Prompt),
		Status:          string(t.Status),
		Priority:        t.Priority,
		AssignedAgentId: optStr(t.AssignedAgentID),
		MaxRetries:      &t.MaxRetries,
		RetryCount:      &t.RetryCount,
		CreatedAt:       t.CreatedAt,
		UpdatedAt:       t.UpdatedAt,
	}
}

func toAPIRun(r domain.Run) gen.Run {
	cost := float32(r.EstimatedCost)
	return gen.Run{
		Id:               r.ID,
		ProjectId:        r.ProjectID,
		ExecutionId:      r.ExecutionID,
		TaskId:           r.TaskID,
		AgentId:          r.AgentID,
		WorkspaceId:      optStr(r.WorkspaceID),
		Attempt:          r.Attempt,
		Status:           string(r.Status),
		AgentSummary:     optStr(r.AgentSummary),
		ErrorMsg:         optStr(r.ErrorMsg),
		TotalTokens:      &r.TotalTokens,
		EstimatedCostUsd: &cost,
		DiffArtifactSha:  optStr(r.DiffArtifactSHA),
		CreatedAt:        r.CreatedAt,
		UpdatedAt:        r.UpdatedAt,
	}
}

func toAPIApproval(a domain.Approval) gen.Approval {
	var payload *map[string]string
	if len(a.Payload) > 0 {
		p := a.Payload
		payload = &p
	}
	return gen.Approval{
		Id:           a.ID,
		ProjectId:    a.ProjectID,
		ExecutionId:  optStr(a.ExecutionID),
		TaskId:       optStr(a.TaskID),
		RunId:        optStr(a.RunID),
		GateType:     string(a.GateType),
		Status:       string(a.Status),
		RiskLevel:    a.RiskLevel,
		Reason:       a.Reason,
		Payload:      payload,
		DecisionBy:   optStr(a.DecisionBy),
		DecisionNote: optStr(a.DecisionNote),
		ChosenOption: optStr(a.ChosenOption),
		CreatedAt:    a.CreatedAt,
		UpdatedAt:    a.UpdatedAt,
	}
}

func toAPIAuditLog(l domain.AuditLog) gen.AuditLog {
	return gen.AuditLog{
		Id:             l.ID,
		ProjectId:      optStr(l.ProjectID),
		Actor:          l.Actor,
		Resource:       l.Resource,
		Action:         l.Action,
		PolicyDecision: l.PolicyDecision,
		ApprovalId:     optStr(l.ApprovalID),
		Result:         l.Result,
		Detail:         optStr(l.Detail),
		CorrelationId:  optStr(l.CorrelationID),
		CreatedAt:      l.CreatedAt,
	}
}
