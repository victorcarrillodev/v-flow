package cli

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	"gopkg.in/yaml.v3"

	"github.com/victorcarrillodev/v-flow/adapters/agents/cliagent"
	"github.com/victorcarrillodev/v-flow/internal/application"
	"github.com/victorcarrillodev/v-flow/internal/capability"
	"github.com/victorcarrillodev/v-flow/internal/domain"
	"github.com/victorcarrillodev/v-flow/internal/orchestrator"
	"github.com/victorcarrillodev/v-flow/internal/policy"
	"github.com/victorcarrillodev/v-flow/internal/storage"
	httpapi "github.com/victorcarrillodev/v-flow/internal/transport/http"
	"github.com/victorcarrillodev/v-flow/internal/transport/http/gen"
	"github.com/victorcarrillodev/v-flow/internal/verification"
	"github.com/victorcarrillodev/v-flow/internal/workspace"
)

func buildServerHooks(
	db *storage.DB,
	bus domain.EventBus,
	registry *application.AgentRegistry,
	wm *workspace.Manager,
	capReg *capability.Registry,
	verifier *verification.Engine,
	controller *orchestrator.Controller,
	planner *orchestrator.Planner,
	recovery *orchestrator.RecoveryService,
	auditSvc *policy.AuditService,
) httpapi.ServerHooks {
	return httpapi.ServerHooks{
		DetectAgents: registry.DetectAll,
		HealthAgent:  registry.HealthCheck,
		UpdateAgentConfig: func(rctx context.Context, id string, binaryPath string, binaryPathSet bool, envRefs map[string]string) (domain.Agent, error) {
			ad, err := registry.Get(id)
			if err != nil {
				return domain.Agent{}, err
			}
			agents, err := db.ListAgents(rctx)
			if err != nil {
				return domain.Agent{}, err
			}
			var target domain.Agent
			found := false
			for _, a := range agents {
				if a.ID == id {
					target = a
					found = true
					break
				}
			}
			if !found {
				desc := ad.Describe()
				target = domain.Agent{ID: desc.ID, Name: desc.Name, AdapterType: desc.AdapterType, NetworkRequired: desc.NetworkRequired, Capabilities: desc.Capabilities}
			}
			if target.Config == nil {
				target.Config = make(map[string]string)
			}
			if binaryPathSet {
				trimmed := strings.TrimSpace(binaryPath)
				if trimmed == "" {
					delete(target.Config, "binary_path")
				} else {
					if err := ad.ValidateConfig(map[string]string{"binary_path": trimmed}); err != nil {
						return domain.Agent{}, err
					}
					target.Config["binary_path"] = trimmed
				}
				if cfgAd, ok := ad.(application.BinaryPathConfigurable); ok {
					cfgAd.SetBinaryPath(trimmed)
				}
			}
			for k, v := range envRefs {
				cleanK := strings.TrimPrefix(strings.TrimSpace(k), "env:")
				if cleanK == "" {
					continue
				}
				if strings.TrimSpace(v) == "" {
					delete(target.Config, "env:"+cleanK)
				} else {
					target.Config["env:"+cleanK] = strings.TrimSpace(v)
				}
			}
			now := time.Now().UTC()
			det, _ := ad.Detect(rctx)
			target.Available = det.Available
			target.Healthy = det.Available
			target.BinaryPath = det.BinaryPath
			target.Version = det.Version
			target.HealthDetail = det.Detail
			target.LastCheckedAt = &now
			saved, err := db.UpsertAgent(rctx, target)
			if err != nil {
				return domain.Agent{}, err
			}
			_, _ = auditSvc.Record(rctx, domain.AuditLog{
				Actor: "user:local", Resource: "agent:" + id, Action: "update_config", PolicyDecision: "allow", Result: "ok", Detail: "updated agent config",
			})
			return saved, nil
		},
		CreateGenericAgent: func(rctx context.Context, id, name, binaryPath string, argTemplate []string, networkRequired bool, envRefs map[string]string) (domain.Agent, error) {
			ad := cliagent.NewGenericWithName(id, name, binaryPath, argTemplate, networkRequired)
			if err := ad.ValidateConfig(map[string]string{"binary_path": binaryPath}); err != nil {
				return domain.Agent{}, err
			}
			registry.Register(ad)
			cfg := map[string]string{"binary_path": binaryPath}
			if len(argTemplate) > 0 {
				cfg["arg_template"] = strings.Join(argTemplate, "\n")
			}
			for k, v := range envRefs {
				cleanK := strings.TrimPrefix(strings.TrimSpace(k), "env:")
				if cleanK != "" && strings.TrimSpace(v) != "" {
					cfg["env:"+cleanK] = strings.TrimSpace(v)
				}
			}
			now := time.Now().UTC()
			det, _ := ad.Detect(rctx)
			desc := ad.Describe()
			saved, err := db.UpsertAgent(rctx, domain.Agent{
				ID: desc.ID, Name: desc.Name, AdapterType: desc.AdapterType,
				BinaryPath: det.BinaryPath, Version: det.Version,
				Available: det.Available, Healthy: det.Available, HealthDetail: det.Detail,
				NetworkRequired: desc.NetworkRequired, Capabilities: desc.Capabilities,
				Config: cfg, LastCheckedAt: &now,
			})
			if err != nil {
				return domain.Agent{}, err
			}
			_, _ = auditSvc.Record(rctx, domain.AuditLog{
				Actor: "user:local", Resource: "agent:" + id, Action: "create_generic_agent", PolicyDecision: "allow", Result: "ok", Detail: name,
			})
			return saved, nil
		},
		InspectProject: func(rctx context.Context, repoPath string) (domain.RepoInspection, []string, error) {
			insp, err := wm.InspectRepo(rctx, repoPath)
			if err != nil {
				return domain.RepoInspection{}, nil, err
			}
			stack := verification.DetectStack(insp.RepoPath)
			return insp, stack, nil
		},
		GetProjectStatus: func(rctx context.Context, projectID string) (gen.ProjectStatus, error) {
			proj, err := db.GetProject(rctx, projectID)
			if err != nil {
				return gen.ProjectStatus{}, err
			}
			insp, err := wm.InspectRepo(rctx, proj.RepoPath)
			if err != nil {
				return gen.ProjectStatus{}, err
			}
			draftYAML, stack, _ := verification.GenerateConfigDraftYAML(proj.RepoPath)
			cfgPath := filepath.Join(filepath.Clean(proj.RepoPath), ".vflow", "config.yaml")
			if existing, readErr := os.ReadFile(cfgPath); readErr == nil && strings.TrimSpace(string(existing)) != "" { //nolint:gosec // Bounded to registered project's .vflow/config.yaml.
				draftYAML = string(existing)
			}
			dirtyFiles := insp.DirtyFiles
			if dirtyFiles == nil {
				dirtyFiles = []string{}
			}
			return gen.ProjectStatus{
				ProjectId:       proj.ID,
				Branch:          insp.Branch,
				HeadCommit:      insp.HeadCommit,
				IsDirty:         insp.IsDirty,
				DirtyFiles:      dirtyFiles,
				DetectedStack:   stack,
				ConfigDraftYaml: &draftYAML,
			}, nil
		},
		ScanCapabilities: func(rctx context.Context, projectID string) (int, int, error) {
			proj, err := db.GetProject(rctx, projectID)
			if err != nil {
				return 0, 0, err
			}
			sum, err := capReg.ScanProject(rctx, proj.ID, proj.RepoPath)
			return sum.Discovered, sum.Quarantined, err
		},
		TrustCapability: capReg.SetTrust,
		VerifyRun: func(rctx context.Context, runID string) (domain.VerificationReport, error) {
			run, err := db.GetRun(rctx, runID)
			if err != nil {
				return domain.VerificationReport{}, err
			}
			task, err := db.GetTask(rctx, run.TaskID)
			if err != nil {
				return domain.VerificationReport{}, err
			}
			ws, err := db.GetWorkspaceByRun(rctx, runID)
			if err != nil {
				return domain.VerificationReport{}, err
			}
			diff, _ := wm.CaptureDiff(rctx, ws)
			rep, err := verifier.Verify(rctx, task, ws, diff)
			if err != nil {
				return domain.VerificationReport{}, err
			}
			return db.InsertVerificationReport(rctx, rep)
		},
		RunWorkflow: func(rctx context.Context, wfID string, vars map[string]string) (domain.Execution, error) {
			wf, err := db.GetWorkflow(rctx, wfID)
			if err != nil {
				return domain.Execution{}, err
			}
			proj, err := db.GetProject(rctx, wf.ProjectID)
			if err != nil {
				return domain.Execution{}, err
			}
			var def domain.WorkflowDefinition
			if err := yaml.Unmarshal([]byte(wf.DefinitionYAML), &def); err != nil {
				return domain.Execution{}, err
			}
			return controller.StartWorkflow(proj, wf.ID, def, vars)
		},
		ResumeExecution: func(_ context.Context, executionID string) (domain.Execution, error) {
			return controller.ResumeExecution(executionID)
		},
		CancelExec: func(_ context.Context, execID string) error {
			return controller.CancelExecution(execID)
		},
		CancelRun: func(_ context.Context, runID string) error {
			return controller.CancelRun(runID)
		},
		RunTask: func(_ context.Context, taskID, agentID string, allowDirty bool) (domain.Run, error) {
			return controller.StartTask(taskID, agentID, allowDirty)
		},
		GetRunDiff: func(rctx context.Context, runID string) (domain.DiffReport, error) {
			ws, err := db.GetWorkspaceByRun(rctx, runID)
			if err != nil {
				return domain.DiffReport{}, err
			}
			diff, err := wm.CaptureDiff(rctx, ws)
			if err != nil {
				return domain.DiffReport{}, err
			}
			if diff.ArtifactSHA != "" {
				if run, rErr := db.GetRun(rctx, runID); rErr == nil && run.DiffArtifactSHA != diff.ArtifactSHA {
					run.DiffArtifactSHA = diff.ArtifactSHA
					_ = db.UpdateRun(rctx, run)
				}
			}
			return diff, nil
		},
		RequestIntegration: func(rctx context.Context, runID string, mode domain.IntegrationMode, targetBranch, commitMsg, actor string) (domain.Approval, error) {
			run, err := db.GetRun(rctx, runID)
			if err != nil {
				return domain.Approval{}, err
			}
			ws, err := db.GetWorkspaceByRun(rctx, runID)
			if err != nil {
				return domain.Approval{}, err
			}
			if actor == "" {
				actor = "user:local"
			}
			payload := map[string]string{
				"mode":          string(mode),
				"branch_name":   ws.BranchName,
				"worktree_path": ws.WorktreePath,
			}
			if targetBranch != "" {
				payload["target_branch"] = targetBranch
			}
			if commitMsg != "" {
				payload["commit_msg"] = commitMsg
			}
			app, err := db.CreateApproval(rctx, domain.Approval{
				ProjectID:   run.ProjectID,
				ExecutionID: run.ExecutionID,
				TaskID:      run.TaskID,
				RunID:       run.ID,
				GateType:    domain.GateIntegration,
				Status:      domain.ApprovalPending,
				RiskLevel:   "high",
				Reason:      fmt.Sprintf("integrate run %s (%s) via %s", run.ID[:8], ws.BranchName, mode),
				Payload:     payload,
			})
			if err != nil {
				return domain.Approval{}, err
			}
			_, _ = auditSvc.Record(rctx, domain.AuditLog{
				ProjectID: run.ProjectID, Actor: actor, Resource: "run:" + run.ID,
				Action: "request_integration", PolicyDecision: "needs_approval", ApprovalID: app.ID,
				Result: "pending", Detail: string(mode),
			})
			if bus != nil {
				_, _ = bus.Publish(rctx, domain.Event{
					ProjectID:   run.ProjectID,
					ExecutionID: run.ExecutionID,
					TaskID:      run.TaskID,
					RunID:       run.ID,
					Actor:       actor,
					Type:        "approval.requested",
					Payload:     map[string]string{"approval_id": app.ID, "gate_type": string(domain.GateIntegration)},
				})
			}
			return app, nil
		},
		IntegrateRun: func(rctx context.Context, runID, approvalID string, mode domain.IntegrationMode, targetBranch, commitMsg string) (domain.IntegrationResult, error) {
			ws, err := db.GetWorkspaceByRun(rctx, runID)
			if err != nil {
				return domain.IntegrationResult{}, err
			}
			res, err := wm.Integrate(rctx, domain.IntegrateRequest{
				Workspace:    ws,
				TargetBranch: targetBranch,
				Mode:         mode,
				ApprovalID:   approvalID,
				CommitMsg:    commitMsg,
			})
			if err != nil {
				return res, err
			}
			_, _ = auditSvc.Record(rctx, domain.AuditLog{
				ProjectID: ws.ProjectID, Actor: "user:local", Resource: "run:" + runID,
				Action: "integrate", PolicyDecision: "approved", ApprovalID: approvalID,
				Result: "ok", Detail: res.Detail,
			})
			return res, nil
		},
		PlanTask: func(rctx context.Context, taskID, agentID, goal string) (domain.Approval, error) {
			task, err := db.GetTask(rctx, taskID)
			if err != nil {
				return domain.Approval{}, err
			}
			proj, err := db.GetProject(rctx, task.ProjectID)
			if err != nil {
				return domain.Approval{}, err
			}
			if goal == "" {
				goal = task.Title
			}
			_, app, err := planner.PlanWithAgent(rctx, proj.ID, agentID, goal, proj.RepoPath)
			return app, err
		},
		OnDecide: func(rctx context.Context, approval domain.Approval) error {
			switch approval.GateType {
			case domain.GateWorkflowApproval:
				if approval.Status == domain.ApprovalApproved && approval.ExecutionID != "" {
					_, err := controller.ResumeExecution(approval.ExecutionID)
					return err
				}
				if approval.Status == domain.ApprovalRejected && approval.ExecutionID != "" {
					return controller.CancelExecution(approval.ExecutionID)
				}
			case domain.GateDirtyWorkingTree:
				if approval.Status == domain.ApprovalApproved && approval.ChosenOption != "cancel" {
					if approval.Payload["task_run"] == "true" && approval.TaskID != "" && approval.RunID != "" {
						return controller.ResumeTaskRun(approval.TaskID, approval.RunID)
					}
					if approval.ExecutionID != "" {
						_, err := controller.ResumeExecution(approval.ExecutionID)
						return err
					}
				} else {
					if approval.Payload["task_run"] != "true" && approval.ExecutionID != "" {
						_ = controller.CancelExecution(approval.ExecutionID)
					}
					if approval.RunID != "" {
						_ = controller.CancelRun(approval.RunID)
					}
					if approval.TaskID != "" {
						if t, err := db.GetTask(rctx, approval.TaskID); err == nil {
							_ = db.UpdateTaskStatus(rctx, t.ID, domain.TaskCancelled, t.AssignedAgentID, t.RetryCount)
						}
					}
				}
			case domain.GatePlanApproval:
				if approval.Status == domain.ApprovalApproved && approval.ExecutionID != "" {
					return planner.ApprovePlan(rctx, approval.ExecutionID, approval.ID)
				}
			case domain.GateDaemonCrashRecovery:
				action := approval.ChosenOption
				if action == "" {
					if approval.Status == domain.ApprovalApproved {
						action = "inspect_and_integrate"
					} else {
						action = "discard"
					}
				}
				return recovery.ResolveInterruptedRun(rctx, approval.ID, action, approval.DecisionBy)
			case domain.GateCapabilityQuarantine:
				capID := approval.Payload["capability_id"]
				if capID != "" {
					trust := domain.TrustBlocked
					if approval.Status == domain.ApprovalApproved {
						trust = domain.TrustTrusted
					}
					_, err := capReg.SetTrust(rctx, capID, trust, approval.DecisionBy, approval.ID, approval.DecisionNote)
					return err
				}
			}
			return nil
		},
	}
}
