package cli

import (
	"context"
	"fmt"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"github.com/spf13/cobra"
	"gopkg.in/yaml.v3"

	"github.com/victorcarrillodev/v-flow/adapters/agents/cliagent"
	"github.com/victorcarrillodev/v-flow/adapters/agents/mock"
	"github.com/victorcarrillodev/v-flow/internal/application"
	"github.com/victorcarrillodev/v-flow/internal/capability"
	"github.com/victorcarrillodev/v-flow/internal/config"
	"github.com/victorcarrillodev/v-flow/internal/domain"
	"github.com/victorcarrillodev/v-flow/internal/events"
	"github.com/victorcarrillodev/v-flow/internal/logging"
	"github.com/victorcarrillodev/v-flow/internal/orchestrator"
	"github.com/victorcarrillodev/v-flow/internal/policy"
	"github.com/victorcarrillodev/v-flow/internal/security"
	"github.com/victorcarrillodev/v-flow/internal/storage"
	httpapi "github.com/victorcarrillodev/v-flow/internal/transport/http"
	"github.com/victorcarrillodev/v-flow/internal/transport/http/gen"
	"github.com/victorcarrillodev/v-flow/internal/verification"
	"github.com/victorcarrillodev/v-flow/internal/workspace"
)

func newDaemonCommand(version string) *cobra.Command {
	var host string
	var port int

	cmd := &cobra.Command{
		Use:   "daemon",
		Short: "Run the persistent local V-Flow daemon",
		RunE: func(cmd *cobra.Command, _ []string) error {
			ctx, stop := signal.NotifyContext(cmd.Context(), os.Interrupt, syscall.SIGTERM)
			defer stop()

			paths, err := config.ResolvePaths()
			if err != nil {
				return err
			}
			if err := paths.EnsureDirs(); err != nil {
				return err
			}
			cfg, err := config.LoadDaemonConfig(paths.ConfigFilePath())
			if err != nil {
				return err
			}
			if host != "" {
				cfg.Host = host
			}
			if port > 0 {
				cfg.Port = port
			}

			redactor := security.NewRedactor()
			logger := logging.NewLogger(os.Stdout, cfg.LogLevel, cfg.LogFormat, redactor.Redact)
			secrets := security.NewSecretStore()
			sandbox := security.NewWorktreeProcessSandbox(paths.WorktreesDir())

			db, err := storage.Open(ctx, paths.DBPath())
			if err != nil {
				return fmt.Errorf("open database: %w", err)
			}
			defer func() { _ = db.Close() }()

			token, err := httpapi.LoadOrCreateToken(paths.AuthTokenPath())
			if err != nil {
				return fmt.Errorf("load auth token: %w", err)
			}
			redactor.Register(token)

			bus := events.NewBus(db, redactor)
			auditSvc := policy.NewAuditService(db, redactor)
			_ = policy.NewEngine(domain.AutonomySupervised)
			artifacts := storage.NewFileArtifactStore(paths.ArtifactsDir())
			wm := workspace.NewManager(paths.WorktreesDir(), db, artifacts)
			wm.SetRedactor(redactor)
			capReg := capability.NewRegistry(db, bus)
			verifier := verification.NewEngine(artifacts, nil)
			verifier.SetSecurity(sandbox, redactor)

			registry := application.NewAgentRegistry(db)
			registry.Register(mock.New())
			registry.Register(cliagent.NewClaude(""))
			registry.Register(cliagent.NewOpenCode(""))
			registry.Register(cliagent.NewCodex(""))
			registry.Register(cliagent.NewGemini(""))

			// Reload any persisted generic-cli agents from SQLite.
			if existingAgents, err := db.ListAgents(ctx); err == nil {
				for _, ea := range existingAgents {
					if ea.AdapterType == "generic-cli" && ea.Config["binary_path"] != "" {
						var tmpl []string
						if raw := ea.Config["arg_template"]; raw != "" {
							tmpl = strings.Split(raw, "\n")
						}
						registry.Register(cliagent.NewGenericWithName(ea.ID, ea.Name, ea.Config["binary_path"], tmpl, ea.NetworkRequired))
					}
				}
			}

			if _, err := registry.DetectAll(ctx); err != nil {
				logger.WarnContext(ctx, "initial agent detection failed", "error", err)
			}

			recovery := orchestrator.NewRecoveryService(db, bus, wm)
			if recovered, err := recovery.RecoverInterruptedRuns(ctx); err != nil {
				logger.WarnContext(ctx, "crash recovery error", "error", err)
			} else if recovered > 0 {
				logger.InfoContext(ctx, "recovered interrupted runs", "count", recovered)
			}

			engine := orchestrator.NewWorkflowEngine(db, bus, registry, wm, verifier, cfg.MaxConcurrency)
			engine.SetSecurity(secrets, redactor)
			controller := orchestrator.NewController(ctx, db, engine)
			planner := orchestrator.NewPlanner(db, registry, bus)

			srv, err := httpapi.NewServer(httpapi.Config{
				Addr:     cfg.ListenAddr(),
				Version:  version,
				Token:    token,
				DB:       db,
				Bus:      bus,
				Redactor: redactor,
				Logger:   logger,
				Hooks:    buildServerHooks(db, registry, wm, capReg, verifier, controller, planner, recovery, auditSvc),
			})
			if err != nil {
				return err
			}

			logger.InfoContext(ctx, "vflow daemon listening",
				"addr", cfg.ListenAddr(),
				"db", paths.DBPath(),
				"token_file", paths.AuthTokenPath(),
			)
			return srv.ListenAndServe(ctx)
		},
	}

	cmd.Flags().StringVar(&host, "host", "", "Listen host (default 127.0.0.1)")
	cmd.Flags().IntVar(&port, "port", 0, "Listen port (default 47890)")
	return cmd
}

func buildServerHooks(
	db *storage.DB,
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
		UpdateAgentConfig: func(rctx context.Context, id, binaryPath string, envRefs map[string]string) (domain.Agent, error) {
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
			if binaryPath != "" {
				if err := ad.ValidateConfig(map[string]string{"binary_path": binaryPath}); err != nil {
					return domain.Agent{}, err
				}
				target.Config["binary_path"] = binaryPath
				if cfgAd, ok := ad.(application.BinaryPathConfigurable); ok {
					cfgAd.SetBinaryPath(binaryPath)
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
			// Asynchronous daemon-scoped execution (Constitution P6, AC-11).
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
		GetRunDiff: func(rctx context.Context, runID string) (domain.DiffReport, error) {
			ws, err := db.GetWorkspaceByRun(rctx, runID)
			if err != nil {
				return domain.DiffReport{}, err
			}
			return wm.CaptureDiff(rctx, ws)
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
