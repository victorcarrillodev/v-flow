package cli

import (
	"context"
	"fmt"
	"os"
	"os/signal"
	"syscall"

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
			artifacts := storage.NewFileArtifactStore(paths.ArtifactsDir())
			wm := workspace.NewManager(paths.WorktreesDir(), db, artifacts)
			capReg := capability.NewRegistry(db, bus)
			verifier := verification.NewEngine(artifacts, nil)

			registry := application.NewAgentRegistry(db)
			registry.Register(mock.New())
			registry.Register(cliagent.NewClaude(""))
			registry.Register(cliagent.NewOpenCode(""))
			registry.Register(cliagent.NewCodex(""))
			registry.Register(cliagent.NewGemini(""))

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
			planner := orchestrator.NewPlanner(db, registry, bus)

			srv, err := httpapi.NewServer(httpapi.Config{
				Addr:    cfg.ListenAddr(),
				Version: version,
				Token:   token,
				DB:      db,
				Bus:     bus,
				Logger:  logger,
				Hooks:   buildServerHooks(db, registry, wm, capReg, verifier, engine, planner),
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
	engine *orchestrator.WorkflowEngine,
	planner *orchestrator.Planner,
) httpapi.ServerHooks {
	return httpapi.ServerHooks{
		DetectAgents: registry.DetectAll,
		HealthAgent:  registry.HealthCheck,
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
			return engine.Execute(rctx, proj, wf.ID, def, vars)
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
			return wm.Integrate(rctx, domain.IntegrateRequest{
				Workspace:    ws,
				TargetBranch: targetBranch,
				Mode:         mode,
				ApprovalID:   approvalID,
				CommitMsg:    commitMsg,
			})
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
	}
}
