package orchestrator

import (
	"context"
	"fmt"
	"sync"
	"time"

	"gopkg.in/yaml.v3"

	"github.com/victorcarrillodev/v-flow/internal/domain"
	"github.com/victorcarrillodev/v-flow/internal/storage"
)

// Controller manages asynchronous execution lifecycles and cancellation handles
// bound strictly to the daemon context (Constitution P6, AC-11).
type Controller struct {
	db     *storage.DB
	engine *WorkflowEngine

	mu         sync.Mutex
	wg         sync.WaitGroup
	daemonCtx  context.Context
	execCancel map[string]context.CancelFunc
	runCancel  map[string]context.CancelFunc
}

// Wait blocks until all active execution goroutines finish or ctx expires.
func (c *Controller) Wait(ctx context.Context) error {
	done := make(chan struct{})
	go func() {
		c.wg.Wait()
		close(done)
	}()
	select {
	case <-done:
		return nil
	case <-ctx.Done():
		return ctx.Err()
	}
}

// NewController constructs a daemon-scoped execution Controller.
func NewController(daemonCtx context.Context, db *storage.DB, engine *WorkflowEngine) *Controller {
	if daemonCtx == nil {
		daemonCtx = context.Background()
	}
	c := &Controller{
		db:         db,
		engine:     engine,
		daemonCtx:  daemonCtx,
		execCancel: make(map[string]context.CancelFunc),
		runCancel:  make(map[string]context.CancelFunc),
	}
	engine.SetRunCanceler(c.registerRunCancel, c.unregisterRunCancel)
	return c
}

func (c *Controller) registerRunCancel(runID string, cancel context.CancelFunc) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.runCancel[runID] = cancel
}

func (c *Controller) unregisterRunCancel(runID string) {
	c.mu.Lock()
	defer c.mu.Unlock()
	delete(c.runCancel, runID)
}

// StartWorkflow validates def, creates the Execution record synchronously, and runs
// the DAG asynchronously in a goroutine bound to the daemon context (never HTTP rctx).
func (c *Controller) StartWorkflow(project domain.Project, wfID string, def domain.WorkflowDefinition, vars map[string]string) (domain.Execution, error) {
	if _, err := domain.ValidateWorkflow(def); err != nil {
		return domain.Execution{}, err
	}

	now := time.Now().UTC()
	execVars := make(map[string]string, len(vars))
	for k, v := range vars {
		execVars[k] = v
	}

	ex, err := c.db.CreateExecution(c.daemonCtx, domain.Execution{
		ProjectID:  project.ID,
		WorkflowID: wfID,
		Name:       def.Name,
		Status:     domain.ExecutionRunning,
		Variables:  execVars,
		StartedAt:  &now,
	})
	if err != nil {
		return domain.Execution{}, err
	}

	runCtx, cancel := context.WithCancel(c.daemonCtx)
	c.mu.Lock()
	c.execCancel[ex.ID] = cancel
	c.mu.Unlock()

	c.wg.Add(1)
	go func() {
		defer c.wg.Done()
		defer func() {
			cancel()
			c.mu.Lock()
			delete(c.execCancel, ex.ID)
			c.mu.Unlock()
		}()
		_, _ = c.engine.executeExisting(runCtx, ex, project, def, nil)
	}()

	return ex, nil
}

// ResumeExecution resumes a paused execution from its persisted WorkflowCheckpoint.
func (c *Controller) ResumeExecution(executionID string) (domain.Execution, error) {
	c.mu.Lock()
	if _, alreadyRunning := c.execCancel[executionID]; alreadyRunning {
		c.mu.Unlock()
		return domain.Execution{}, fmt.Errorf("%w: execution %s is already running", domain.ErrConflict, executionID)
	}
	c.mu.Unlock()

	ex, err := c.db.GetExecution(c.daemonCtx, executionID)
	if err != nil {
		return domain.Execution{}, err
	}
	if ex.Status != domain.ExecutionPaused {
		return domain.Execution{}, fmt.Errorf("%w: execution %s status is %s, expected paused", domain.ErrConflict, executionID, ex.Status)
	}
	cp, err := c.db.GetWorkflowCheckpoint(c.daemonCtx, executionID)
	if err != nil {
		return domain.Execution{}, fmt.Errorf("%w: no checkpoint for execution %s", domain.ErrValidation, executionID)
	}
	if cp.ApprovalID != "" {
		app, appErr := c.db.GetApproval(c.daemonCtx, cp.ApprovalID)
		if appErr != nil {
			return domain.Execution{}, fmt.Errorf("%w: approval %s not found", domain.ErrApprovalRequired, cp.ApprovalID)
		}
		if app.Status != domain.ApprovalApproved || (app.GateType == domain.GateDirtyWorkingTree && app.ChosenOption == "cancel") {
			return domain.Execution{}, fmt.Errorf("%w: approval %s is %s", domain.ErrApprovalRequired, cp.ApprovalID, app.Status)
		}
	}
	wf, err := c.db.GetWorkflow(c.daemonCtx, ex.WorkflowID)
	if err != nil {
		return domain.Execution{}, err
	}
	proj, err := c.db.GetProject(c.daemonCtx, ex.ProjectID)
	if err != nil {
		return domain.Execution{}, err
	}
	var def domain.WorkflowDefinition
	if err := yaml.Unmarshal([]byte(wf.DefinitionYAML), &def); err != nil {
		return domain.Execution{}, err
	}

	runCtx, cancel := context.WithCancel(c.daemonCtx)
	c.mu.Lock()
	if _, alreadyRunning := c.execCancel[ex.ID]; alreadyRunning {
		c.mu.Unlock()
		cancel()
		return domain.Execution{}, fmt.Errorf("%w: execution %s is already running", domain.ErrConflict, executionID)
	}
	c.execCancel[ex.ID] = cancel
	c.mu.Unlock()

	_ = c.db.UpdateExecutionStatus(c.daemonCtx, ex.ID, domain.ExecutionRunning, "", ex.StartedAt, nil)
	ex.Status = domain.ExecutionRunning

	c.wg.Add(1)
	go func() {
		defer c.wg.Done()
		defer func() {
			cancel()
			c.mu.Lock()
			delete(c.execCancel, ex.ID)
			c.mu.Unlock()
		}()
		_, _ = c.engine.executeExisting(runCtx, ex, proj, def, &cp)
	}()

	return ex, nil
}

// CancelExecution cancels an active execution and persists ExecutionCancelled with a fresh context.
func (c *Controller) CancelExecution(executionID string) error {
	ex, err := c.db.GetExecution(context.Background(), executionID)
	if err != nil {
		return err
	}

	c.mu.Lock()
	cancel, ok := c.execCancel[executionID]
	c.mu.Unlock()
	if ok && cancel != nil {
		cancel()
	}

	bgCtx, bgCancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer bgCancel()
	now := time.Now().UTC()
	if ex.Status == domain.ExecutionRunning || ex.Status == domain.ExecutionPaused || ex.Status == domain.ExecutionPending {
		if err := c.db.UpdateExecutionStatus(bgCtx, ex.ID, domain.ExecutionCancelled, "cancelled by user", ex.StartedAt, &now); err != nil {
			return err
		}
		c.engine.emit(bgCtx, ex, "", "", "execution.cancelled", map[string]string{"status": "cancelled"})
	}
	_ = c.db.DeleteWorkflowCheckpoint(bgCtx, ex.ID)
	return nil
}

// CancelRun cancels an active run and persists RunCancelled with a fresh context.
func (c *Controller) CancelRun(runID string) error {
	run, err := c.db.GetRun(context.Background(), runID)
	if err != nil {
		return err
	}

	c.mu.Lock()
	cancel, ok := c.runCancel[runID]
	c.mu.Unlock()
	if ok && cancel != nil {
		cancel()
	}

	bgCtx, bgCancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer bgCancel()
	if run.Status == domain.RunRunning || run.Status == domain.RunVerifying || run.Status == domain.RunPending {
		now := time.Now().UTC()
		run.Status = domain.RunCancelled
		run.ErrorMsg = "cancelled by user"
		run.CompletedAt = &now
		if err := c.db.UpdateRun(bgCtx, run); err != nil {
			return err
		}
		if run.TaskID != "" {
			if task, tErr := c.db.GetTask(bgCtx, run.TaskID); tErr == nil {
				_ = c.db.UpdateTaskStatus(bgCtx, task.ID, domain.TaskCancelled, task.AssignedAgentID, task.RetryCount)
			}
		}
		if c.engine.bus != nil {
			_, _ = c.engine.bus.Publish(bgCtx, domain.Event{
				ProjectID:   run.ProjectID,
				ExecutionID: run.ExecutionID,
				TaskID:      run.TaskID,
				RunID:       run.ID,
				Actor:       "user:local",
				Type:        "run.cancelled",
				Payload:     map[string]string{"status": "cancelled"},
			})
		}
	}
	return nil
}
