package httpapi

import (
	"context"
	"errors"
	"fmt"

	"github.com/victorcarrillodev/v-flow/internal/domain"
	"github.com/victorcarrillodev/v-flow/internal/transport/http/gen"
)

func (s *Server) ListTasks(ctx context.Context, req gen.ListTasksRequestObject) (gen.ListTasksResponseObject, error) {
	tasks, err := s.db.ListTasks(ctx, ptrVal(req.Params.ProjectId), ptrVal(req.Params.ExecutionId))
	if err != nil {
		return nil, err
	}
	out := make(gen.ListTasks200JSONResponse, len(tasks))
	for i, t := range tasks {
		out[i] = toAPITask(t)
	}
	return out, nil
}

func (s *Server) CreateTask(ctx context.Context, req gen.CreateTaskRequestObject) (gen.CreateTaskResponseObject, error) {
	if req.Body == nil || req.Body.ProjectId == "" || req.Body.Title == "" {
		return gen.CreateTask400JSONResponse{ErrorResponseJSONResponse: errPayload("validation_error", "project_id and title are required")}, nil
	}
	execID := ptrVal(req.Body.ExecutionId)
	if execID == "" {
		ex, err := s.db.CreateExecution(ctx, domain.Execution{
			ProjectID: req.Body.ProjectId,
			Name:      "task: " + req.Body.Title,
			Status:    domain.ExecutionPending,
		})
		if err != nil {
			return gen.CreateTask400JSONResponse{ErrorResponseJSONResponse: errPayload("create_execution_failed", err.Error())}, nil
		}
		execID = ex.ID
	}
	task, err := s.db.CreateTask(ctx, domain.Task{
		ProjectID:       req.Body.ProjectId,
		ExecutionID:     execID,
		Key:             ptrVal(req.Body.Key),
		Title:           req.Body.Title,
		Description:     ptrVal(req.Body.Description),
		Prompt:          ptrVal(req.Body.Prompt),
		AssignedAgentID: ptrVal(req.Body.AssignedAgentId),
		Priority:        ptrIntVal(req.Body.Priority),
		MaxRetries:      ptrIntVal(req.Body.MaxRetries),
		TimeoutSeconds:  ptrIntVal(req.Body.TimeoutSeconds),
		Status:          domain.TaskDraft,
	})
	if err != nil {
		return gen.CreateTask400JSONResponse{ErrorResponseJSONResponse: errPayload("create_failed", err.Error())}, nil
	}
	return gen.CreateTask201JSONResponse(toAPITask(task)), nil
}

func (s *Server) GetTask(ctx context.Context, req gen.GetTaskRequestObject) (gen.GetTaskResponseObject, error) {
	task, err := s.db.GetTask(ctx, req.Id)
	if err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			return gen.GetTask404JSONResponse{ErrorResponseJSONResponse: errPayload("not_found", err.Error())}, nil
		}
		return nil, err
	}
	return gen.GetTask200JSONResponse(toAPITask(task)), nil
}

func (s *Server) PlanTask(ctx context.Context, req gen.PlanTaskRequestObject) (gen.PlanTaskResponseObject, error) {
	if s.hooks.PlanTask == nil {
		return gen.PlanTask404JSONResponse{ErrorResponseJSONResponse: errPayload("not_configured", "planner not wired")}, nil
	}
	agentID, goal := "", ""
	if req.Body != nil {
		agentID = ptrVal(req.Body.AgentId)
		goal = ptrVal(req.Body.Goal)
	}
	approval, err := s.hooks.PlanTask(ctx, req.Id, agentID, goal)
	if err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			return gen.PlanTask404JSONResponse{ErrorResponseJSONResponse: errPayload("not_found", err.Error())}, nil
		}
		return nil, err
	}
	return gen.PlanTask202JSONResponse(toAPIApproval(approval)), nil
}

func (s *Server) ListRuns(ctx context.Context, req gen.ListRunsRequestObject) (gen.ListRunsResponseObject, error) {
	runs, err := s.db.ListRuns(ctx, ptrVal(req.Params.TaskId), ptrVal(req.Params.ExecutionId))
	if err != nil {
		return nil, err
	}
	out := make(gen.ListRuns200JSONResponse, len(runs))
	for i, r := range runs {
		out[i] = toAPIRun(r)
	}
	return out, nil
}

func (s *Server) GetRun(ctx context.Context, req gen.GetRunRequestObject) (gen.GetRunResponseObject, error) {
	run, err := s.db.GetRun(ctx, req.Id)
	if err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			return gen.GetRun404JSONResponse{ErrorResponseJSONResponse: errPayload("not_found", err.Error())}, nil
		}
		return nil, err
	}
	return gen.GetRun200JSONResponse(toAPIRun(run)), nil
}

func (s *Server) CancelRun(ctx context.Context, req gen.CancelRunRequestObject) (gen.CancelRunResponseObject, error) {
	if s.hooks.CancelRun != nil {
		if err := s.hooks.CancelRun(ctx, req.Id); err != nil {
			if errors.Is(err, domain.ErrNotFound) {
				return gen.CancelRun404JSONResponse{ErrorResponseJSONResponse: errPayload("not_found", err.Error())}, nil
			}
			return nil, err
		}
	}
	run, err := s.db.GetRun(ctx, req.Id)
	if err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			return gen.CancelRun404JSONResponse{ErrorResponseJSONResponse: errPayload("not_found", err.Error())}, nil
		}
		return nil, err
	}
	return gen.CancelRun200JSONResponse(toAPIRun(run)), nil
}

func (s *Server) GetRunDiff(ctx context.Context, req gen.GetRunDiffRequestObject) (gen.GetRunDiffResponseObject, error) {
	if s.hooks.GetRunDiff == nil {
		return gen.GetRunDiff404JSONResponse{ErrorResponseJSONResponse: errPayload("not_configured", "workspace manager not wired")}, nil
	}
	diff, err := s.hooks.GetRunDiff(ctx, req.Id)
	if err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			return gen.GetRunDiff404JSONResponse{ErrorResponseJSONResponse: errPayload("not_found", err.Error())}, nil
		}
		return nil, err
	}
	files := make([]gen.DiffFileStat, len(diff.Files))
	for i, f := range diff.Files {
		files[i] = gen.DiffFileStat{Path: f.Path, Status: f.Status, Additions: f.Additions, Deletions: f.Deletions}
	}
	var artSHA *string
	if diff.ArtifactSHA != "" {
		artSHA = &diff.ArtifactSHA
	}
	return gen.GetRunDiff200JSONResponse{
		WorktreePath: diff.WorktreePath,
		BranchName:   diff.BranchName,
		BaseCommit:   diff.BaseCommit,
		Files:        files,
		Patch:        diff.Patch,
		ArtifactSha:  artSHA,
	}, nil
}

func (s *Server) IntegrateRun(ctx context.Context, req gen.IntegrateRunRequestObject) (gen.IntegrateRunResponseObject, error) {
	if req.Body == nil || req.Body.ApprovalId == "" {
		return gen.IntegrateRun403JSONResponse{Code: "approval_required", Message: "approved approval_id is required"}, nil
	}
	if s.hooks.IntegrateRun == nil {
		return gen.IntegrateRun400JSONResponse{ErrorResponseJSONResponse: errPayload("not_configured", "workspace manager not wired")}, nil
	}
	res, err := s.hooks.IntegrateRun(
		ctx,
		req.Id,
		req.Body.ApprovalId,
		domain.IntegrationMode(req.Body.Mode),
		ptrVal(req.Body.TargetBranch),
		ptrVal(req.Body.CommitMsg),
	)
	if err != nil {
		if errors.Is(err, domain.ErrApprovalRequired) {
			return gen.IntegrateRun403JSONResponse{Code: "approval_required", Message: err.Error()}, nil
		}
		if errors.Is(err, domain.ErrNotFound) {
			return gen.IntegrateRun404JSONResponse{Code: "not_found", Message: err.Error()}, nil
		}
		return gen.IntegrateRun400JSONResponse{ErrorResponseJSONResponse: errPayload("integration_failed", err.Error())}, nil
	}
	var sha *string
	if res.CommitSHA != "" {
		sha = &res.CommitSHA
	}
	return gen.IntegrateRun200JSONResponse{
		Mode:       string(res.Mode),
		BranchName: res.BranchName,
		TargetRef:  res.TargetRef,
		CommitSha:  sha,
		Detail:     res.Detail,
	}, nil
}

func (s *Server) ListApprovals(ctx context.Context, req gen.ListApprovalsRequestObject) (gen.ListApprovalsResponseObject, error) {
	apps, err := s.db.ListApprovals(ctx, ptrVal(req.Params.Status))
	if err != nil {
		return nil, err
	}
	out := make(gen.ListApprovals200JSONResponse, len(apps))
	for i, a := range apps {
		out[i] = toAPIApproval(a)
	}
	return out, nil
}

func (s *Server) DecideApproval(ctx context.Context, req gen.DecideApprovalRequestObject) (gen.DecideApprovalResponseObject, error) {
	if req.Body == nil || (req.Body.Decision != "approved" && req.Body.Decision != "rejected") {
		return gen.DecideApproval400JSONResponse{ErrorResponseJSONResponse: errPayload("validation_error", "decision must be approved or rejected")}, nil
	}
	if _, err := s.db.GetApproval(ctx, req.Id); err != nil {
		if errors.Is(err, domain.ErrNotFound) {
			return gen.DecideApproval404JSONResponse{Code: "not_found", Message: err.Error()}, nil
		}
		return nil, err
	}
	actor := ptrVal(req.Body.Actor)
	if actor == "" {
		actor = "user:local"
	}
	updated, err := s.db.DecidePendingApproval(ctx, req.Id, domain.ApprovalStatus(req.Body.Decision), actor, ptrVal(req.Body.Note), ptrVal(req.Body.ChosenOption))
	if err != nil {
		if errors.Is(err, domain.ErrConflict) {
			return gen.DecideApproval409JSONResponse{Code: "already_decided", Message: err.Error()}, nil
		}
		return nil, err
	}
	if s.audit != nil {
		if _, err := s.audit.Record(ctx, domain.AuditLog{
			ProjectID:      updated.ProjectID,
			Actor:          actor,
			Resource:       "approval:" + updated.ID,
			Action:         "decide",
			PolicyDecision: string(updated.Status),
			ApprovalID:     updated.ID,
			Result:         "ok",
			Detail:         updated.DecisionNote,
		}); err != nil {
			s.logger.WarnContext(ctx, "failed to record approval audit log", "error", err)
		}
	} else {
		s.recordAudit(ctx, updated.ProjectID, actor, "approval:"+updated.ID, "decide", string(updated.Status), "ok", updated.DecisionNote)
	}
	if s.bus != nil {
		_, _ = s.bus.Publish(ctx, domain.Event{
			ProjectID:   updated.ProjectID,
			ExecutionID: updated.ExecutionID,
			TaskID:      updated.TaskID,
			RunID:       updated.RunID,
			Actor:       actor,
			Type:        "approval.decided",
			Payload:     map[string]string{"approval_id": updated.ID, "status": string(updated.Status)},
		})
	}
	if s.hooks.OnDecide != nil {
		if err := s.hooks.OnDecide(ctx, updated); err != nil {
			s.logger.WarnContext(ctx, "approval callback failed", "approval_id", updated.ID, "error", err)
			return nil, fmt.Errorf("apply approval decision: %w", err)
		}
	}
	return gen.DecideApproval200JSONResponse(toAPIApproval(updated)), nil
}

func (s *Server) ListAuditLogs(ctx context.Context, req gen.ListAuditLogsRequestObject) (gen.ListAuditLogsResponseObject, error) {
	limit := 100
	if req.Params.Limit != nil && *req.Params.Limit > 0 {
		limit = *req.Params.Limit
		if limit > 500 {
			limit = 500
		}
	}
	logs, err := s.db.ListAuditLogsFiltered(
		ctx,
		ptrVal(req.Params.ProjectId),
		ptrVal(req.Params.RunId),
		ptrVal(req.Params.Actor),
		ptrVal(req.Params.Action),
		limit,
	)
	if err != nil {
		return nil, err
	}
	out := make(gen.ListAuditLogs200JSONResponse, len(logs))
	for i, l := range logs {
		out[i] = toAPIAuditLog(l)
	}
	return out, nil
}
