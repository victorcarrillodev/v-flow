package httpapi

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"

	"gopkg.in/yaml.v3"

	"github.com/victorcarrillodev/v-flow/internal/domain"
	"github.com/victorcarrillodev/v-flow/internal/transport/http/gen"
	"github.com/victorcarrillodev/v-flow/internal/workspace"
)

func (s *Server) ListDirectories(_ context.Context, req gen.ListDirectoriesRequestObject) (gen.ListDirectoriesResponseObject, error) {
	home, err := os.UserHomeDir()
	if err != nil {
		return gen.ListDirectories400JSONResponse{ErrorResponseJSONResponse: errPayload("home_unavailable", err.Error())}, nil
	}
	target := strings.TrimSpace(ptrVal(req.Params.Path))
	if target == "" {
		target = home
	}
	if strings.ContainsRune(target, '\x00') {
		return gen.ListDirectories400JSONResponse{ErrorResponseJSONResponse: errPayload("invalid_path", "path contains invalid characters")}, nil
	}
	cleanTarget, absErr := filepath.Abs(target)
	if absErr != nil {
		return gen.ListDirectories400JSONResponse{ErrorResponseJSONResponse: errPayload("invalid_path", absErr.Error())}, nil
	}
	info, err := os.Stat(cleanTarget)
	if err != nil {
		return gen.ListDirectories400JSONResponse{ErrorResponseJSONResponse: errPayload("not_found", fmt.Sprintf("cannot access directory: %v", err))}, nil
	}
	if !info.IsDir() {
		return gen.ListDirectories400JSONResponse{ErrorResponseJSONResponse: errPayload("not_a_directory", "path is not a directory")}, nil
	}

	dirEntries, err := os.ReadDir(cleanTarget)
	if err != nil {
		return gen.ListDirectories400JSONResponse{ErrorResponseJSONResponse: errPayload("read_failed", err.Error())}, nil
	}

	entries := make([]gen.DirectoryEntry, 0, len(dirEntries))
	for _, de := range dirEntries {
		if strings.HasPrefix(de.Name(), ".") {
			continue
		}
		full := filepath.Join(cleanTarget, de.Name())
		subInfo, statErr := os.Stat(full)
		if statErr != nil || !subInfo.IsDir() {
			continue
		}
		_, gitErr := os.Stat(filepath.Join(full, ".git"))
		entries = append(entries, gen.DirectoryEntry{
			Name:      de.Name(),
			Path:      full,
			IsGitRepo: gitErr == nil,
		})
	}
	sort.Slice(entries, func(i, j int) bool {
		if entries[i].IsGitRepo != entries[j].IsGitRepo {
			return entries[i].IsGitRepo
		}
		return strings.ToLower(entries[i].Name) < strings.ToLower(entries[j].Name)
	})

	parent := filepath.Dir(cleanTarget)
	return gen.ListDirectories200JSONResponse{
		CurrentPath: cleanTarget,
		ParentPath:  parent,
		Entries:     entries,
	}, nil
}

func (s *Server) SaveProjectConfig(ctx context.Context, req gen.SaveProjectConfigRequestObject) (gen.SaveProjectConfigResponseObject, error) {
	if req.Body == nil || strings.TrimSpace(req.Body.YamlContent) == "" {
		return gen.SaveProjectConfig400JSONResponse{ErrorResponseJSONResponse: errPayload("validation_error", "yaml_content is required")}, nil
	}
	var parsed map[string]any
	if err := yaml.Unmarshal([]byte(req.Body.YamlContent), &parsed); err != nil {
		return gen.SaveProjectConfig400JSONResponse{ErrorResponseJSONResponse: errPayload("invalid_yaml", err.Error())}, nil
	}
	proj, err := s.db.GetProject(ctx, req.Id)
	if err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			return gen.SaveProjectConfig404JSONResponse{Code: "not_found", Message: err.Error()}, nil
		}
		return nil, err
	}
	_, cfgDir, cfgPath, resolveErr := workspace.ResolveProjectConfigPath(proj.RepoPath)
	if resolveErr != nil {
		return gen.SaveProjectConfig400JSONResponse{ErrorResponseJSONResponse: errPayload("validation_error", resolveErr.Error())}, nil
	}
	if err := os.MkdirAll(cfgDir, 0o700); err != nil {
		return gen.SaveProjectConfig400JSONResponse{ErrorResponseJSONResponse: errPayload("write_failed", err.Error())}, nil
	}
	if err := os.WriteFile(cfgPath, []byte(req.Body.YamlContent), 0o600); err != nil { //nolint:gosec // Non-symlink path strictly inside resolvedRepo.
		return gen.SaveProjectConfig400JSONResponse{ErrorResponseJSONResponse: errPayload("write_failed", err.Error())}, nil
	}
	s.recordAudit(ctx, proj.ID, "user:local", "project:"+proj.ID, "save_config", "allow", "ok", cfgPath)
	return gen.SaveProjectConfig200JSONResponse{
		ProjectId: proj.ID,
		Path:      cfgPath,
		Saved:     true,
	}, nil
}

func (s *Server) UpdateAgentConfig(ctx context.Context, req gen.UpdateAgentConfigRequestObject) (gen.UpdateAgentConfigResponseObject, error) {
	if req.Body == nil {
		return gen.UpdateAgentConfig400JSONResponse{ErrorResponseJSONResponse: errPayload("validation_error", "request body is required")}, nil
	}
	if s.hooks.UpdateAgentConfig == nil {
		return gen.UpdateAgentConfig400JSONResponse{ErrorResponseJSONResponse: errPayload("not_configured", "agent config hook not wired")}, nil
	}
	var envRefs map[string]string
	if req.Body.EnvRefs != nil {
		envRefs = *req.Body.EnvRefs
	}
	agent, err := s.hooks.UpdateAgentConfig(ctx, req.Id, ptrVal(req.Body.BinaryPath), req.Body.BinaryPath != nil, envRefs)
	if err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			return gen.UpdateAgentConfig404JSONResponse{Code: "not_found", Message: err.Error()}, nil
		}
		return gen.UpdateAgentConfig400JSONResponse{ErrorResponseJSONResponse: errPayload("update_failed", err.Error())}, nil
	}
	return gen.UpdateAgentConfig200JSONResponse(toAPIAgent(agent)), nil
}

func (s *Server) CreateGenericAgent(ctx context.Context, req gen.CreateGenericAgentRequestObject) (gen.CreateGenericAgentResponseObject, error) {
	if req.Body == nil || strings.TrimSpace(req.Body.Id) == "" || strings.TrimSpace(req.Body.Name) == "" || strings.TrimSpace(req.Body.BinaryPath) == "" {
		return gen.CreateGenericAgent400JSONResponse{ErrorResponseJSONResponse: errPayload("validation_error", "id, name, and binary_path are required")}, nil
	}
	if s.hooks.CreateGenericAgent == nil {
		return gen.CreateGenericAgent400JSONResponse{ErrorResponseJSONResponse: errPayload("not_configured", "generic agent hook not wired")}, nil
	}
	var args []string
	if req.Body.ArgTemplate != nil {
		args = *req.Body.ArgTemplate
	}
	var envRefs map[string]string
	if req.Body.EnvRefs != nil {
		envRefs = *req.Body.EnvRefs
	}
	netReq := false
	if req.Body.NetworkRequired != nil {
		netReq = *req.Body.NetworkRequired
	}
	agent, err := s.hooks.CreateGenericAgent(ctx, strings.TrimSpace(req.Body.Id), strings.TrimSpace(req.Body.Name), strings.TrimSpace(req.Body.BinaryPath), args, netReq, envRefs)
	if err != nil {
		return gen.CreateGenericAgent400JSONResponse{ErrorResponseJSONResponse: errPayload("create_failed", err.Error())}, nil
	}
	return gen.CreateGenericAgent201JSONResponse(toAPIAgent(agent)), nil
}

func (s *Server) ResumeExecution(ctx context.Context, req gen.ResumeExecutionRequestObject) (gen.ResumeExecutionResponseObject, error) {
	if s.hooks.ResumeExecution == nil {
		return gen.ResumeExecution400JSONResponse{ErrorResponseJSONResponse: errPayload("not_configured", "resume hook not wired")}, nil
	}
	ex, err := s.hooks.ResumeExecution(ctx, req.Id)
	if err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			return gen.ResumeExecution404JSONResponse{Code: "not_found", Message: err.Error()}, nil
		}
		return gen.ResumeExecution400JSONResponse{ErrorResponseJSONResponse: errPayload("resume_failed", err.Error())}, nil
	}
	return gen.ResumeExecution202JSONResponse(toAPIExecution(ex)), nil
}

func (s *Server) RunTask(ctx context.Context, req gen.RunTaskRequestObject) (gen.RunTaskResponseObject, error) {
	if s.hooks.RunTask == nil {
		return gen.RunTask400JSONResponse{ErrorResponseJSONResponse: errPayload("not_configured", "task runner not wired")}, nil
	}
	agentID := ""
	allowDirty := false
	if req.Body != nil {
		agentID = ptrVal(req.Body.AgentId)
		if req.Body.AllowDirtyFromHead != nil {
			allowDirty = *req.Body.AllowDirtyFromHead
		}
	}
	run, err := s.hooks.RunTask(ctx, req.Id, agentID, allowDirty)
	if err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			return gen.RunTask404JSONResponse{Code: "not_found", Message: err.Error()}, nil
		}
		return gen.RunTask400JSONResponse{ErrorResponseJSONResponse: errPayload("run_failed", err.Error())}, nil
	}
	return gen.RunTask202JSONResponse(toAPIRun(run)), nil
}

func (s *Server) RequestRunIntegration(ctx context.Context, req gen.RequestRunIntegrationRequestObject) (gen.RequestRunIntegrationResponseObject, error) {
	if req.Body == nil {
		return gen.RequestRunIntegration400JSONResponse{ErrorResponseJSONResponse: errPayload("validation_error", "request body is required")}, nil
	}
	if s.hooks.RequestIntegration == nil {
		return gen.RequestRunIntegration400JSONResponse{ErrorResponseJSONResponse: errPayload("not_configured", "integration hook not wired")}, nil
	}
	app, err := s.hooks.RequestIntegration(
		ctx,
		req.Id,
		domain.IntegrationMode(req.Body.Mode),
		ptrVal(req.Body.TargetBranch),
		ptrVal(req.Body.CommitMsg),
		ptrVal(req.Body.Actor),
	)
	if err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			return gen.RequestRunIntegration404JSONResponse{Code: "not_found", Message: err.Error()}, nil
		}
		return gen.RequestRunIntegration400JSONResponse{ErrorResponseJSONResponse: errPayload("request_failed", err.Error())}, nil
	}
	return gen.RequestRunIntegration201JSONResponse(toAPIApproval(app)), nil
}

func (s *Server) recordAudit(ctx context.Context, projectID, actor, resource, action, decision, result, detail string) {
	if s.audit != nil {
		_, _ = s.audit.Record(ctx, domain.AuditLog{
			ProjectID:      projectID,
			Actor:          actor,
			Resource:       resource,
			Action:         action,
			PolicyDecision: decision,
			Result:         result,
			Detail:         detail,
		})
		return
	}
	if s.redactor != nil {
		detail = s.redactor.Redact(detail)
		resource = s.redactor.Redact(resource)
	}
	_, _ = s.db.InsertAuditLog(ctx, domain.AuditLog{
		ProjectID:      projectID,
		Actor:          actor,
		Resource:       resource,
		Action:         action,
		PolicyDecision: decision,
		Result:         result,
		Detail:         detail,
	})
}
