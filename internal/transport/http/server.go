package httpapi

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"net"
	"net/http"
	"time"

	"github.com/victorcarrillodev/v-flow/internal/domain"
	"github.com/victorcarrillodev/v-flow/internal/logging"
	"github.com/victorcarrillodev/v-flow/internal/policy"
	"github.com/victorcarrillodev/v-flow/internal/storage"
	"github.com/victorcarrillodev/v-flow/internal/transport/http/gen"
)

// Server exposes V-Flow's local-only HTTP REST API and WebSocket event stream.
type Server struct {
	version      string
	token        string
	startedAt    time.Time
	db           *storage.DB
	bus          domain.EventBus
	audit        *policy.AuditService
	redactor     domain.SecretRedactor
	logger       *slog.Logger
	pingInterval time.Duration

	httpServer *http.Server
	hooks      ServerHooks
}

// ServerHooks allows Phase 2 and Phase 3 services to plug into REST handlers cleanly.
type ServerHooks struct {
	DetectAgents       func(ctx context.Context) ([]domain.Agent, error)
	HealthAgent        func(ctx context.Context, id string) (domain.HealthResult, error)
	UpdateAgentConfig  func(ctx context.Context, id string, binaryPath string, binaryPathSet bool, envRefs map[string]string) (domain.Agent, error)
	CreateGenericAgent func(ctx context.Context, id, name, binaryPath string, argTemplate []string, networkRequired bool, envRefs map[string]string) (domain.Agent, error)
	InspectProject     func(ctx context.Context, repoPath string) (domain.RepoInspection, []string, error)
	GetProjectStatus   func(ctx context.Context, projectID string) (gen.ProjectStatus, error)
	ScanCapabilities   func(ctx context.Context, projectID string) (discovered, quarantined int, err error)
	TrustCapability    func(ctx context.Context, capID string, status domain.TrustStatus, actor, approvalID, note string) (domain.Capability, error)
	VerifyRun          func(ctx context.Context, runID string) (domain.VerificationReport, error)
	RunWorkflow        func(ctx context.Context, workflowID string, vars map[string]string) (domain.Execution, error)
	ResumeExecution    func(ctx context.Context, executionID string) (domain.Execution, error)
	GetRunDiff         func(ctx context.Context, runID string) (domain.DiffReport, error)
	RequestIntegration func(ctx context.Context, runID string, mode domain.IntegrationMode, targetBranch, commitMsg, actor string) (domain.Approval, error)
	IntegrateRun       func(ctx context.Context, runID, approvalID string, mode domain.IntegrationMode, targetBranch, commitMsg string) (domain.IntegrationResult, error)
	RunTask            func(ctx context.Context, taskID, agentID string, allowDirty bool) (domain.Run, error)
	CancelRun          func(ctx context.Context, runID string) error
	CancelExec         func(ctx context.Context, execID string) error
	PlanTask           func(ctx context.Context, taskID, agentID, goal string) (domain.Approval, error)
	OnDecide           func(ctx context.Context, approval domain.Approval) error
}

// Config configures the local HTTP/WS Server.
type Config struct {
	Addr         string
	Version      string
	Token        string
	DB           *storage.DB
	Bus          domain.EventBus
	Audit        *policy.AuditService
	Redactor     domain.SecretRedactor
	Logger       *slog.Logger
	PingInterval time.Duration
	Hooks        ServerHooks
}

// NewServer constructs a configured Server bound exclusively to loopback addresses.
func NewServer(cfg Config) (*Server, error) {
	if err := ensureLoopback(cfg.Addr); err != nil {
		return nil, err
	}
	if cfg.Token == "" {
		return nil, fmt.Errorf("%w: server bearer token is required", domain.ErrValidation)
	}
	logger := cfg.Logger
	if logger == nil {
		logger = slog.Default()
	}

	auditSvc := cfg.Audit
	if auditSvc == nil && cfg.DB != nil {
		auditSvc = policy.NewAuditService(cfg.DB, cfg.Redactor)
	}
	s := &Server{
		version:      cfg.Version,
		token:        cfg.Token,
		startedAt:    time.Now().UTC(),
		db:           cfg.DB,
		bus:          cfg.Bus,
		audit:        auditSvc,
		redactor:     cfg.Redactor,
		logger:       logger,
		pingInterval: cfg.PingInterval,
		hooks:        cfg.Hooks,
	}

	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/v1/events/ws", s.handleEventsWS)

	strictHandler := gen.NewStrictHandlerWithOptions(s, nil, gen.StrictHTTPServerOptions{
		RequestErrorHandlerFunc: func(w http.ResponseWriter, r *http.Request, err error) {
			msg := "invalid request payload"
			if err != nil {
				msg = err.Error()
				if s.redactor != nil {
					msg = s.redactor.Redact(msg)
				}
			}
			writeJSONError(w, http.StatusBadRequest, "bad_request", msg, logging.CorrelationIDFromContext(r.Context()))
		},
		ResponseErrorHandlerFunc: func(w http.ResponseWriter, r *http.Request, err error) {
			corrID := logging.CorrelationIDFromContext(r.Context())
			switch {
			case errors.Is(err, domain.ErrValidation):
				msg := err.Error()
				if s.redactor != nil {
					msg = s.redactor.Redact(msg)
				}
				writeJSONError(w, http.StatusBadRequest, "validation_error", msg, corrID)
			case errors.Is(err, domain.ErrNotFound):
				writeJSONError(w, http.StatusNotFound, "not_found", "resource not found", corrID)
			case errors.Is(err, domain.ErrConflict):
				writeJSONError(w, http.StatusConflict, "conflict", "resource conflict", corrID)
			case errors.Is(err, domain.ErrUnauthorized):
				writeJSONError(w, http.StatusForbidden, "forbidden", "forbidden", corrID)
			default:
				s.logger.ErrorContext(r.Context(), "internal handler error", "error", err, "path", r.URL.Path)
				writeJSONError(w, http.StatusInternalServerError, "internal_error", "internal server error", corrID)
			}
		},
	})
	gen.HandlerFromMux(strictHandler, mux)

	s.httpServer = &http.Server{
		Addr:              cfg.Addr,
		Handler:           s.securityMiddleware(mux),
		ReadHeaderTimeout: 10 * time.Second,
		ReadTimeout:       30 * time.Second,
		WriteTimeout:      5 * time.Minute,
		IdleTimeout:       120 * time.Second,
	}
	return s, nil
}

// Handler returns the wrapped http.Handler (useful for httptest servers).
func (s *Server) Handler() http.Handler {
	return s.httpServer.Handler
}

// ListenAndServe starts serving on the configured loopback address until ctx is cancelled.
func (s *Server) ListenAndServe(ctx context.Context) error {
	var lc net.ListenConfig
	ln, err := lc.Listen(ctx, "tcp", s.httpServer.Addr)
	if err != nil {
		return fmt.Errorf("listen %s: %w", s.httpServer.Addr, err)
	}

	errCh := make(chan error, 1)
	go func() {
		if err := s.httpServer.Serve(ln); err != nil && err != http.ErrServerClosed {
			errCh <- err
		}
		close(errCh)
	}()

	select {
	case <-ctx.Done():
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		return s.httpServer.Shutdown(shutdownCtx)
	case err := <-errCh:
		return err
	}
}

func ensureLoopback(addr string) error {
	if addr == "" {
		return fmt.Errorf("%w: listen address is required", domain.ErrValidation)
	}
	host, _, err := net.SplitHostPort(addr)
	if err != nil {
		return fmt.Errorf("invalid listen addr %q: %w", addr, err)
	}
	if host == "localhost" || host == "127.0.0.1" || host == "::1" {
		return nil
	}
	ip := net.ParseIP(host)
	if ip != nil && ip.IsLoopback() {
		return nil
	}
	return fmt.Errorf("%w: refusing to bind non-loopback address %q", domain.ErrValidation, addr)
}
