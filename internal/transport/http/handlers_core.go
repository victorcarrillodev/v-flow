package httpapi

import (
	"context"
	"errors"
	"time"

	"gopkg.in/yaml.v3"

	"github.com/victorcarrillodev/v-flow/internal/domain"
	"github.com/victorcarrillodev/v-flow/internal/transport/http/gen"
)

func (s *Server) GetHealth(ctx context.Context, _ gen.GetHealthRequestObject) (gen.GetHealthResponseObject, error) {
	dbOK := s.db != nil && s.db.Ping(ctx) == nil
	uptime := int(time.Since(s.startedAt).Seconds())
	status := "ok"
	if !dbOK {
		status = "degraded"
	}
	return gen.GetHealth200JSONResponse{
		Status:        status,
		Version:       s.version,
		DbOk:          dbOK,
		UptimeSeconds: &uptime,
	}, nil
}

func (s *Server) ListProjects(ctx context.Context, _ gen.ListProjectsRequestObject) (gen.ListProjectsResponseObject, error) {
	projects, err := s.db.ListProjects(ctx)
	if err != nil {
		return nil, err
	}
	out := make(gen.ListProjects200JSONResponse, len(projects))
	for i, p := range projects {
		out[i] = toAPIProject(p)
	}
	return out, nil
}

func (s *Server) CreateProject(ctx context.Context, req gen.CreateProjectRequestObject) (gen.CreateProjectResponseObject, error) {
	if req.Body == nil || req.Body.Name == "" || req.Body.RepoPath == "" {
		return gen.CreateProject400JSONResponse{ErrorResponseJSONResponse: errPayload("validation_error", "name and repo_path are required")}, nil
	}
	branch := "main"
	if req.Body.DefaultBranch != nil && *req.Body.DefaultBranch != "" {
		branch = *req.Body.DefaultBranch
	}
	repoPath := req.Body.RepoPath
	var stack []string
	if s.hooks.InspectProject != nil {
		insp, detected, err := s.hooks.InspectProject(ctx, repoPath)
		if err != nil {
			return gen.CreateProject400JSONResponse{ErrorResponseJSONResponse: errPayload("invalid_repo", err.Error())}, nil
		}
		repoPath = insp.RepoPath
		stack = detected
		if req.Body.DefaultBranch == nil || *req.Body.DefaultBranch == "" {
			branch = insp.Branch
		}
	}
	proj, err := s.db.CreateProject(ctx, domain.Project{
		Name:          req.Body.Name,
		RepoPath:      repoPath,
		DefaultBranch: branch,
		DetectedStack: stack,
	})
	if err != nil {
		return gen.CreateProject400JSONResponse{ErrorResponseJSONResponse: errPayload("create_failed", err.Error())}, nil
	}
	return gen.CreateProject201JSONResponse(toAPIProject(proj)), nil
}

func (s *Server) GetProject(ctx context.Context, req gen.GetProjectRequestObject) (gen.GetProjectResponseObject, error) {
	proj, err := s.db.GetProject(ctx, req.Id)
	if err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			return gen.GetProject404JSONResponse{ErrorResponseJSONResponse: errPayload("not_found", err.Error())}, nil
		}
		return nil, err
	}
	return gen.GetProject200JSONResponse(toAPIProject(proj)), nil
}

func (s *Server) DeleteProject(ctx context.Context, req gen.DeleteProjectRequestObject) (gen.DeleteProjectResponseObject, error) {
	if err := s.db.DeleteProject(ctx, req.Id); err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			return gen.DeleteProject404JSONResponse{ErrorResponseJSONResponse: errPayload("not_found", err.Error())}, nil
		}
		return nil, err
	}
	return gen.DeleteProject204Response{}, nil
}

func (s *Server) ListAgents(ctx context.Context, _ gen.ListAgentsRequestObject) (gen.ListAgentsResponseObject, error) {
	agents, err := s.db.ListAgents(ctx)
	if err != nil {
		return nil, err
	}
	out := make(gen.ListAgents200JSONResponse, len(agents))
	for i, a := range agents {
		out[i] = toAPIAgent(a)
	}
	return out, nil
}

func (s *Server) DetectAgents(ctx context.Context, _ gen.DetectAgentsRequestObject) (gen.DetectAgentsResponseObject, error) {
	if s.hooks.DetectAgents == nil {
		agents, err := s.db.ListAgents(ctx)
		if err != nil {
			return nil, err
		}
		out := make(gen.DetectAgents200JSONResponse, len(agents))
		for i, a := range agents {
			out[i] = toAPIAgent(a)
		}
		return out, nil
	}
	agents, err := s.hooks.DetectAgents(ctx)
	if err != nil {
		return nil, err
	}
	out := make(gen.DetectAgents200JSONResponse, len(agents))
	for i, a := range agents {
		out[i] = toAPIAgent(a)
	}
	return out, nil
}

func (s *Server) CheckAgentHealth(ctx context.Context, req gen.CheckAgentHealthRequestObject) (gen.CheckAgentHealthResponseObject, error) {
	if s.hooks.HealthAgent == nil {
		return gen.CheckAgentHealth404JSONResponse{Code: "not_configured", Message: "agent registry not wired"}, nil
	}
	res, err := s.hooks.HealthAgent(ctx, req.Id)
	if err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			return gen.CheckAgentHealth404JSONResponse{Code: "not_found", Message: err.Error()}, nil
		}
		return nil, err
	}
	return gen.CheckAgentHealth200JSONResponse{Id: req.Id, Healthy: res.Healthy, Detail: res.Detail}, nil
}

func (s *Server) ListWorkflows(ctx context.Context, req gen.ListWorkflowsRequestObject) (gen.ListWorkflowsResponseObject, error) {
	projectID := ptrVal(req.Params.ProjectId)
	wfs, err := s.db.ListWorkflows(ctx, projectID)
	if err != nil {
		return nil, err
	}
	out := make(gen.ListWorkflows200JSONResponse, len(wfs))
	for i, wf := range wfs {
		out[i] = toAPIWorkflow(wf)
	}
	return out, nil
}

func (s *Server) CreateWorkflow(ctx context.Context, req gen.CreateWorkflowRequestObject) (gen.CreateWorkflowResponseObject, error) {
	if req.Body == nil || req.Body.ProjectId == "" || req.Body.Name == "" || req.Body.DefinitionYaml == "" {
		return gen.CreateWorkflow400JSONResponse{ErrorResponseJSONResponse: errPayload("validation_error", "project_id, name, and definition_yaml are required")}, nil
	}
	var def domain.WorkflowDefinition
	if err := yaml.Unmarshal([]byte(req.Body.DefinitionYaml), &def); err != nil {
		return gen.CreateWorkflow400JSONResponse{ErrorResponseJSONResponse: errPayload("invalid_yaml", err.Error())}, nil
	}
	if _, err := domain.ValidateWorkflow(def); err != nil {
		return gen.CreateWorkflow400JSONResponse{ErrorResponseJSONResponse: errPayload("invalid_workflow", err.Error())}, nil
	}
	wf, err := s.db.CreateWorkflow(ctx, domain.Workflow{
		ProjectID:      req.Body.ProjectId,
		Name:           req.Body.Name,
		Description:    ptrVal(req.Body.Description),
		SchemaVersion:  def.SchemaVersion,
		DefinitionYAML: req.Body.DefinitionYaml,
		Version:        1,
	})
	if err != nil {
		return gen.CreateWorkflow400JSONResponse{ErrorResponseJSONResponse: errPayload("create_failed", err.Error())}, nil
	}
	return gen.CreateWorkflow201JSONResponse(toAPIWorkflow(wf)), nil
}

func (s *Server) GetWorkflow(ctx context.Context, req gen.GetWorkflowRequestObject) (gen.GetWorkflowResponseObject, error) {
	wf, err := s.db.GetWorkflow(ctx, req.Id)
	if err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			return gen.GetWorkflow404JSONResponse{ErrorResponseJSONResponse: errPayload("not_found", err.Error())}, nil
		}
		return nil, err
	}
	return gen.GetWorkflow200JSONResponse(toAPIWorkflow(wf)), nil
}

func (s *Server) UpdateWorkflow(ctx context.Context, req gen.UpdateWorkflowRequestObject) (gen.UpdateWorkflowResponseObject, error) {
	if req.Body == nil || req.Body.Name == "" || req.Body.DefinitionYaml == "" {
		return gen.UpdateWorkflow400JSONResponse{ErrorResponseJSONResponse: errPayload("validation_error", "name and definition_yaml are required")}, nil
	}
	var def domain.WorkflowDefinition
	if err := yaml.Unmarshal([]byte(req.Body.DefinitionYaml), &def); err != nil {
		return gen.UpdateWorkflow400JSONResponse{ErrorResponseJSONResponse: errPayload("invalid_yaml", err.Error())}, nil
	}
	if _, err := domain.ValidateWorkflow(def); err != nil {
		return gen.UpdateWorkflow400JSONResponse{ErrorResponseJSONResponse: errPayload("invalid_workflow", err.Error())}, nil
	}
	updated, err := s.db.UpdateWorkflow(ctx, domain.Workflow{
		ID:             req.Id,
		Name:           req.Body.Name,
		Description:    ptrVal(req.Body.Description),
		SchemaVersion:  def.SchemaVersion,
		DefinitionYAML: req.Body.DefinitionYaml,
	})
	if err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			return gen.UpdateWorkflow404JSONResponse{Code: "not_found", Message: err.Error()}, nil
		}
		return gen.UpdateWorkflow400JSONResponse{ErrorResponseJSONResponse: errPayload("update_failed", err.Error())}, nil
	}
	return gen.UpdateWorkflow200JSONResponse(toAPIWorkflow(updated)), nil
}

func (s *Server) ValidateWorkflow(ctx context.Context, req gen.ValidateWorkflowRequestObject) (gen.ValidateWorkflowResponseObject, error) {
	wf, err := s.db.GetWorkflow(ctx, req.Id)
	if err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			return gen.ValidateWorkflow404JSONResponse{ErrorResponseJSONResponse: errPayload("not_found", err.Error())}, nil
		}
		return nil, err
	}
	var def domain.WorkflowDefinition
	if err := yaml.Unmarshal([]byte(wf.DefinitionYAML), &def); err != nil {
		msg := err.Error()
		return gen.ValidateWorkflow200JSONResponse{Valid: false, Error: &msg}, nil
	}
	order, err := domain.ValidateWorkflow(def)
	if err != nil {
		msg := err.Error()
		return gen.ValidateWorkflow200JSONResponse{Valid: false, Error: &msg}, nil
	}
	return gen.ValidateWorkflow200JSONResponse{Valid: true, Order: &order}, nil
}

func (s *Server) RunWorkflow(ctx context.Context, req gen.RunWorkflowRequestObject) (gen.RunWorkflowResponseObject, error) {
	if s.hooks.RunWorkflow == nil {
		return gen.RunWorkflow400JSONResponse{ErrorResponseJSONResponse: errPayload("not_configured", "workflow engine not wired")}, nil
	}
	var vars map[string]string
	if req.Body != nil && req.Body.Variables != nil {
		vars = *req.Body.Variables
	}
	ex, err := s.hooks.RunWorkflow(ctx, req.Id, vars)
	if err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			return gen.RunWorkflow404JSONResponse{Code: "not_found", Message: err.Error()}, nil
		}
		return gen.RunWorkflow400JSONResponse{ErrorResponseJSONResponse: errPayload("run_failed", err.Error())}, nil
	}
	return gen.RunWorkflow202JSONResponse(toAPIExecution(ex)), nil
}

func (s *Server) ListExecutions(ctx context.Context, req gen.ListExecutionsRequestObject) (gen.ListExecutionsResponseObject, error) {
	execs, err := s.db.ListExecutions(ctx, ptrVal(req.Params.ProjectId))
	if err != nil {
		return nil, err
	}
	out := make(gen.ListExecutions200JSONResponse, len(execs))
	for i, ex := range execs {
		out[i] = toAPIExecution(ex)
	}
	return out, nil
}

func (s *Server) GetExecution(ctx context.Context, req gen.GetExecutionRequestObject) (gen.GetExecutionResponseObject, error) {
	ex, err := s.db.GetExecution(ctx, req.Id)
	if err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			return gen.GetExecution404JSONResponse{ErrorResponseJSONResponse: errPayload("not_found", err.Error())}, nil
		}
		return nil, err
	}
	return gen.GetExecution200JSONResponse(toAPIExecution(ex)), nil
}

func (s *Server) CancelExecution(ctx context.Context, req gen.CancelExecutionRequestObject) (gen.CancelExecutionResponseObject, error) {
	if s.hooks.CancelExec != nil {
		if err := s.hooks.CancelExec(ctx, req.Id); err != nil {
			if errors.Is(err, domain.ErrNotFound) {
				return gen.CancelExecution404JSONResponse{ErrorResponseJSONResponse: errPayload("not_found", err.Error())}, nil
			}
			return nil, err
		}
	}
	ex, err := s.db.GetExecution(ctx, req.Id)
	if err != nil {
		return gen.CancelExecution404JSONResponse{ErrorResponseJSONResponse: errPayload("not_found", err.Error())}, nil
	}
	return gen.CancelExecution200JSONResponse(toAPIExecution(ex)), nil
}
