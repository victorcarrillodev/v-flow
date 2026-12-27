package cli

import (
	"context"
	"encoding/json"
	"fmt"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"github.com/spf13/cobra"

	"github.com/victorcarrillodev/v-flow/adapters/agents/cliagent"
	"github.com/victorcarrillodev/v-flow/adapters/agents/mock"
	"github.com/victorcarrillodev/v-flow/internal/application"
	"github.com/victorcarrillodev/v-flow/internal/capability"
	"github.com/victorcarrillodev/v-flow/internal/config"
	"github.com/victorcarrillodev/v-flow/internal/events"
	"github.com/victorcarrillodev/v-flow/internal/logging"
	"github.com/victorcarrillodev/v-flow/internal/orchestrator"
	"github.com/victorcarrillodev/v-flow/internal/policy"
	"github.com/victorcarrillodev/v-flow/internal/security"
	"github.com/victorcarrillodev/v-flow/internal/storage"
	httpapi "github.com/victorcarrillodev/v-flow/internal/transport/http"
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
			artifacts := storage.NewFileArtifactStore(paths.ArtifactsDir())
			wm := workspace.NewManager(paths.WorktreesDir(), db, artifacts)
			wm.SetRedactor(redactor)
			capReg := capability.NewRegistry(db, bus)
			capReg.SetAuditService(auditSvc)
			verifier := verification.NewEngine(artifacts, nil)
			verifier.SetSecurity(sandbox, redactor)

			registry := application.NewAgentRegistry(db)
			registry.Register(mock.New())
			registry.Register(cliagent.NewClaude(""))
			registry.Register(cliagent.NewOpenCode(""))
			registry.Register(cliagent.NewCodex(""))
			registry.Register(cliagent.NewGemini(""))
			registry.Register(cliagent.NewAntigravity(""))
			registry.Register(cliagent.NewAider(""))
			registry.Register(cliagent.NewCursor(""))
			registry.Register(cliagent.NewCopilot(""))
			registry.Register(cliagent.NewQwen(""))

			// Reload any persisted generic-cli agents from SQLite.
			if existingAgents, err := db.ListAgents(ctx); err == nil {
				for _, ea := range existingAgents {
					if ea.AdapterType == "generic-cli" && ea.Config["binary_path"] != "" {
						var tmpl []string
						if raw := ea.Config["arg_template"]; raw != "" {
							if err := json.Unmarshal([]byte(raw), &tmpl); err != nil {
								tmpl = strings.Split(raw, "\n")
							}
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
				Audit:    auditSvc,
				Redactor: redactor,
				Logger:   logger,
				Hooks:    buildServerHooks(db, bus, registry, wm, capReg, verifier, controller, planner, recovery, auditSvc),
			})
			if err != nil {
				return err
			}

			logger.InfoContext(ctx, "vflow daemon listening",
				"addr", cfg.ListenAddr(),
				"db", paths.DBPath(),
				"token_file", paths.AuthTokenPath(),
			)
			srvErr := srv.ListenAndServe(ctx)
			shutCtx, shutCancel := context.WithTimeout(context.Background(), 5*time.Second)
			defer shutCancel()
			_ = controller.Wait(shutCtx)
			return srvErr
		},
	}

	cmd.Flags().StringVar(&host, "host", "", "Listen host (default 127.0.0.1)")
	cmd.Flags().IntVar(&port, "port", 0, "Listen port (default 47890)")
	return cmd
}
