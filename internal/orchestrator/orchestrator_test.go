package orchestrator_test

import (
	"context"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"testing"

	"github.com/victorcarrillodev/v-flow/adapters/agents/mock"
	"github.com/victorcarrillodev/v-flow/internal/application"
	"github.com/victorcarrillodev/v-flow/internal/domain"
	"github.com/victorcarrillodev/v-flow/internal/events"
	"github.com/victorcarrillodev/v-flow/internal/orchestrator"
	"github.com/victorcarrillodev/v-flow/internal/storage"
	"github.com/victorcarrillodev/v-flow/internal/workspace"
)

type failingVerifier struct{}

func (failingVerifier) Verify(_ context.Context, task domain.Task, _ domain.Workspace, _ domain.DiffReport) (domain.VerificationReport, error) {
	return domain.VerificationReport{
		ProjectID: task.ProjectID,
		TaskID:    task.ID,
		Status:    "failed",
		Summary:   "unit tests failed",
	}, nil
}

func setupOrchestratorEnv(t *testing.T) (context.Context, *storage.DB, *events.Bus, *application.AgentRegistry, *workspace.Manager, domain.Project) {
	t.Helper()
	ctx := context.Background()
	tmp := t.TempDir()
	repo := filepath.Join(tmp, "repo")
	if err := os.MkdirAll(repo, 0o700); err != nil {
		t.Fatalf("mkdir repo: %v", err)
	}
	for _, c := range [][]string{
		{"git", "init", "-b", "main"},
		{"git", "config", "user.name", "Test"},
		{"git", "config", "user.email", "test@local"},
	} {
		cmd := exec.Command(c[0], c[1:]...)
		cmd.Dir = repo
		if out, err := cmd.CombinedOutput(); err != nil {
			t.Fatalf("%v: %v (%s)", c, err, out)
		}
	}
	if err := os.WriteFile(filepath.Join(repo, "README.md"), []byte("# init\n"), 0o600); err != nil {
		t.Fatalf("write README: %v", err)
	}
	for _, c := range [][]string{{"git", "add", "."}, {"git", "commit", "-m", "init"}} {
		cmd := exec.Command(c[0], c[1:]...)
		cmd.Dir = repo
		if out, err := cmd.CombinedOutput(); err != nil {
			t.Fatalf("%v: %v (%s)", c, err, out)
		}
	}

	db, err := storage.Open(ctx, filepath.Join(tmp, "orch.db"))
	if err != nil {
		t.Fatalf("storage.Open: %v", err)
	}
	t.Cleanup(func() { _ = db.Close() })

	bus := events.NewBus(db, nil)
	art := storage.NewFileArtifactStore(filepath.Join(tmp, "artifacts"))
	wm := workspace.NewManager(filepath.Join(tmp, "worktrees"), db, art)
	reg := application.NewAgentRegistry(db)
	reg.Register(mock.New())
	proj, err := db.CreateProject(ctx, domain.Project{Name: "orch", RepoPath: repo, DefaultBranch: "main"})
	if err != nil {
		t.Fatalf("CreateProject: %v", err)
	}
	return ctx, db, bus, reg, wm, proj
}

func TestWorkflowEngine_ConditionalRoutingPauseAndVerificationFailure(t *testing.T) {
	ctx, db, bus, reg, wm, proj := setupOrchestratorEnv(t)

	// 1. Conditional routing skips false branch.
	engine := orchestrator.NewWorkflowEngine(db, bus, reg, wm, nil, 2)
	def := domain.WorkflowDefinition{
		SchemaVersion: "1.0",
		Name:          "branching",
		Nodes: []domain.WorkflowNode{
			{ID: "t", Type: domain.NodeTrigger},
			{ID: "c", Type: domain.NodeCondition, Config: map[string]string{"expr": "flag==yes"}},
			{ID: "yes_task", Type: domain.NodeTask, Config: map[string]string{"title": "Taken"}},
			{ID: "no_task", Type: domain.NodeTask, Config: map[string]string{"title": "Skipped"}},
			{ID: "e", Type: domain.NodeEnd},
		},
		Edges: []domain.WorkflowEdge{
			{Source: "t", Target: "c"},
			{Source: "c", Target: "yes_task", Condition: "true"},
			{Source: "c", Target: "no_task", Condition: "false"},
			{Source: "yes_task", Target: "e"},
			{Source: "no_task", Target: "e"},
		},
	}
	ex, err := engine.Execute(ctx, proj, "", def, map[string]string{"flag": "yes"})
	if err != nil || ex.Status != domain.ExecutionSucceeded {
		t.Fatalf("branching workflow failed: %s err=%v", ex.Status, err)
	}
	tasks, _ := db.ListTasks(ctx, proj.ID, ex.ID)
	if len(tasks) != 1 || tasks[0].Key != "yes_task" {
		t.Fatalf("expected only yes_task executed, got %+v", tasks)
	}

	// 2. Approval node pauses execution.
	pauseDef := domain.WorkflowDefinition{
		SchemaVersion: "1.0",
		Name:          "pause-test",
		Nodes: []domain.WorkflowNode{
			{ID: "t", Type: domain.NodeTrigger},
			{ID: "a", Type: domain.NodeApproval, Config: map[string]string{"reason": "hold"}},
			{ID: "e", Type: domain.NodeEnd},
		},
		Edges: []domain.WorkflowEdge{
			{Source: "t", Target: "a"},
			{Source: "a", Target: "e"},
		},
	}
	pausedEx, err := engine.Execute(ctx, proj, "", pauseDef, nil)
	if err != nil || pausedEx.Status != domain.ExecutionPaused {
		t.Fatalf("expected paused execution, got %s err=%v", pausedEx.Status, err)
	}

	// 3. Failing verification fails workflow (run an agent node first so Run FK exists).
	failEngine := orchestrator.NewWorkflowEngine(db, bus, reg, wm, failingVerifier{}, 2)
	verDef := domain.WorkflowDefinition{
		SchemaVersion: "1.0",
		Name:          "ver-fail",
		Nodes: []domain.WorkflowNode{
			{ID: "t", Type: domain.NodeTrigger},
			{ID: "ag", Type: domain.NodeAgent, Config: map[string]string{"agent_id": "mock", "prompt": "work"}},
			{ID: "v", Type: domain.NodeVerification},
			{ID: "e", Type: domain.NodeEnd},
		},
		Edges: []domain.WorkflowEdge{
			{Source: "t", Target: "ag"},
			{Source: "ag", Target: "v"},
			{Source: "v", Target: "e"},
		},
	}
	failedEx, err := failEngine.Execute(ctx, proj, "", verDef, nil)
	if !errors.Is(err, domain.ErrValidation) || failedEx.Status != domain.ExecutionFailed {
		t.Fatalf("expected failed verification workflow, got %s err=%v", failedEx.Status, err)
	}
}

func TestPlanner_ManualAndCycleRejection(t *testing.T) {
	ctx, db, bus, reg, _, proj := setupOrchestratorEnv(t)
	planner := orchestrator.NewPlanner(db, reg, bus)

	_, tasks, err := planner.CreateManualPlan(ctx, proj.ID, "manual", orchestrator.PlanDraft{
		SchemaVersion: "1.0",
		Tasks: []orchestrator.PlanDraftTask{
			{Key: "a", Title: "First"},
			{Key: "b", Title: "Second", DependsOn: []string{"a"}},
		},
	})
	if err != nil || len(tasks) != 2 {
		t.Fatalf("CreateManualPlan failed: len=%d err=%v", len(tasks), err)
	}

	_, _, err = planner.CreateManualPlan(ctx, proj.ID, "cyclic", orchestrator.PlanDraft{
		SchemaVersion: "1.0",
		Tasks: []orchestrator.PlanDraftTask{
			{Key: "a", Title: "A", DependsOn: []string{"b"}},
			{Key: "b", Title: "B", DependsOn: []string{"a"}},
		},
	})
	if !errors.Is(err, domain.ErrCycleDetected) {
		t.Fatalf("expected ErrCycleDetected, got %v", err)
	}
}

func TestRecoveryService_ResolveRetryAndDiscard(t *testing.T) {
	ctx, db, bus, _, wm, proj := setupOrchestratorEnv(t)
	ex, _ := db.CreateExecution(ctx, domain.Execution{ProjectID: proj.ID, Name: "rec", Status: domain.ExecutionRunning})
	rec := orchestrator.NewRecoveryService(db, bus, wm)

	// Retry path
	t1, _ := db.CreateTask(ctx, domain.Task{ProjectID: proj.ID, ExecutionID: ex.ID, Key: "r1", Title: "Retry me", Status: domain.TaskRunning})
	r1, _ := db.CreateRun(ctx, domain.Run{ProjectID: proj.ID, ExecutionID: ex.ID, TaskID: t1.ID, AgentID: "mock", Status: domain.RunRunning})
	if _, err := rec.RecoverInterruptedRuns(ctx); err != nil {
		t.Fatalf("RecoverInterruptedRuns retry: %v", err)
	}
	apps, _ := db.ListApprovals(ctx, string(domain.ApprovalPending))
	if len(apps) != 1 || apps[0].RunID != r1.ID {
		t.Fatalf("expected 1 pending recovery approval, got %+v", apps)
	}
	if err := rec.ResolveInterruptedRun(ctx, apps[0].ID, "retry", "user:vic"); err != nil {
		t.Fatalf("ResolveInterruptedRun(retry): %v", err)
	}
	gotT1, _ := db.GetTask(ctx, t1.ID)
	if gotT1.Status != domain.TaskReady || gotT1.RetryCount != 1 {
		t.Fatalf("expected retried task ready with count=1, got %+v", gotT1)
	}

	// Discard path cleans up worktree
	t2, _ := db.CreateTask(ctx, domain.Task{ProjectID: proj.ID, ExecutionID: ex.ID, Key: "r2", Title: "Discard me", Status: domain.TaskRunning})
	r2, _ := db.CreateRun(ctx, domain.Run{ProjectID: proj.ID, ExecutionID: ex.ID, TaskID: t2.ID, AgentID: "mock", Status: domain.RunRunning})
	ws, err := wm.CreateWorktree(ctx, domain.CreateWorktreeRequest{ProjectID: proj.ID, RunID: r2.ID, TaskSlug: "r2", RepoPath: proj.RepoPath})
	if err != nil {
		t.Fatalf("CreateWorktree: %v", err)
	}
	if _, err := rec.RecoverInterruptedRuns(ctx); err != nil {
		t.Fatalf("RecoverInterruptedRuns discard: %v", err)
	}
	apps, _ = db.ListApprovals(ctx, string(domain.ApprovalPending))
	if len(apps) != 1 || apps[0].RunID != r2.ID {
		t.Fatalf("expected 1 pending recovery approval for r2, got %+v", apps)
	}
	if err := rec.ResolveInterruptedRun(ctx, apps[0].ID, "discard", "user:vic"); err != nil {
		t.Fatalf("ResolveInterruptedRun(discard): %v", err)
	}
	gotT2, _ := db.GetTask(ctx, t2.ID)
	if gotT2.Status != domain.TaskCancelled {
		t.Fatalf("expected cancelled task after discard, got %s", gotT2.Status)
	}
	if _, err := os.Stat(ws.WorktreePath); !os.IsNotExist(err) {
		t.Fatalf("expected discarded worktree to be removed")
	}
}
