package integration_test

import (
	"context"
	"os"
	"os/exec"
	"path/filepath"
	"sync/atomic"
	"testing"
	"time"

	"github.com/victorcarrillodev/v-flow/adapters/agents/mock"
	"github.com/victorcarrillodev/v-flow/internal/application"
	"github.com/victorcarrillodev/v-flow/internal/domain"
	"github.com/victorcarrillodev/v-flow/internal/events"
	"github.com/victorcarrillodev/v-flow/internal/orchestrator"
	"github.com/victorcarrillodev/v-flow/internal/scheduler"
	"github.com/victorcarrillodev/v-flow/internal/storage"
	"github.com/victorcarrillodev/v-flow/internal/workspace"
)

func initRepo(t *testing.T) string {
	t.Helper()
	dir := t.TempDir()
	for _, c := range [][]string{
		{"git", "init", "-b", "main"},
		{"git", "config", "user.name", "Test"},
		{"git", "config", "user.email", "test@local"},
	} {
		cmd := exec.Command(c[0], c[1:]...)
		cmd.Dir = dir
		if out, err := cmd.CombinedOutput(); err != nil {
			t.Fatalf("%v: %v (%s)", c, err, out)
		}
	}
	if err := os.WriteFile(filepath.Join(dir, "README.md"), []byte("# vflow test\n"), 0o600); err != nil {
		t.Fatalf("write README: %v", err)
	}
	for _, c := range [][]string{{"git", "add", "."}, {"git", "commit", "-m", "init"}} {
		cmd := exec.Command(c[0], c[1:]...)
		cmd.Dir = dir
		if out, err := cmd.CombinedOutput(); err != nil {
			t.Fatalf("%v: %v (%s)", c, err, out)
		}
	}
	return dir
}

func TestPhase2_E2E_ParallelDAGWorkflowPlannerAndCrashRecovery(t *testing.T) {
	ctx := context.Background()
	tmp := t.TempDir()
	repo := initRepo(t)

	db, err := storage.Open(ctx, filepath.Join(tmp, "e2e.db"))
	if err != nil {
		t.Fatalf("storage.Open: %v", err)
	}
	defer db.Close()

	bus := events.NewBus(db, nil)
	art := storage.NewFileArtifactStore(filepath.Join(tmp, "artifacts"))
	wm := workspace.NewManager(filepath.Join(tmp, "worktrees"), db, art)
	reg := application.NewAgentRegistry(db)
	reg.Register(mock.New())
	if _, err := reg.DetectAll(ctx); err != nil {
		t.Fatalf("DetectAll: %v", err)
	}

	proj, err := db.CreateProject(ctx, domain.Project{Name: "e2e", RepoPath: repo, DefaultBranch: "main"})
	if err != nil {
		t.Fatalf("CreateProject: %v", err)
	}

	// 1. Planner: Plan with Agent -> strict JSON draft -> human approval -> ready.
	planner := orchestrator.NewPlanner(db, reg, bus)
	planEx, planApp, err := planner.PlanWithAgent(ctx, proj.ID, "mock", "build auth", repo)
	if err != nil {
		t.Fatalf("PlanWithAgent: %v", err)
	}
	if planApp.GateType != domain.GatePlanApproval {
		t.Fatalf("expected GatePlanApproval, got %s", planApp.GateType)
	}
	if _, err := db.DecideApproval(ctx, planApp.ID, domain.ApprovalApproved, "user:vic", "lgtm", ""); err != nil {
		t.Fatalf("DecideApproval: %v", err)
	}
	if err := planner.ApprovePlan(ctx, planEx.ID, planApp.ID); err != nil {
		t.Fatalf("ApprovePlan: %v", err)
	}

	// 2. Parallel DAG (2 concurrent tasks + 1 dependent) in real Git worktrees with MockAdapter.
	parEx, err := db.CreateExecution(ctx, domain.Execution{ProjectID: proj.ID, Name: "parallel-dag", Status: domain.ExecutionRunning})
	if err != nil {
		t.Fatalf("CreateExecution: %v", err)
	}
	tA, _ := db.CreateTask(ctx, domain.Task{ProjectID: proj.ID, ExecutionID: parEx.ID, Key: "a", Title: "A", Status: domain.TaskReady})
	tB, _ := db.CreateTask(ctx, domain.Task{ProjectID: proj.ID, ExecutionID: parEx.ID, Key: "b", Title: "B", Status: domain.TaskReady})
	tC, _ := db.CreateTask(ctx, domain.Task{ProjectID: proj.ID, ExecutionID: parEx.ID, Key: "c", Title: "C", Status: domain.TaskReady})
	deps := []domain.TaskDependency{{TaskID: tC.ID, DependsOnID: tA.ID}, {TaskID: tC.ID, DependsOnID: tB.ID}}

	var active, maxSeen int32
	sched := scheduler.New(2, db, bus, reg)
	err = sched.RunDAG(ctx, []domain.Task{tA, tB, tC}, deps, func(runCtx context.Context, task domain.Task) error {
		cur := atomic.AddInt32(&active, 1)
		for {
			prev := atomic.LoadInt32(&maxSeen)
			if cur <= prev || atomic.CompareAndSwapInt32(&maxSeen, prev, cur) {
				break
			}
		}
		defer atomic.AddInt32(&active, -1)

		run, err := db.CreateRun(runCtx, domain.Run{
			ProjectID: proj.ID, ExecutionID: parEx.ID, TaskID: task.ID, AgentID: "mock", Status: domain.RunRunning,
		})
		if err != nil {
			return err
		}
		ws, err := wm.CreateWorktree(runCtx, domain.CreateWorktreeRequest{
			ProjectID: proj.ID, RunID: run.ID, TaskSlug: task.Key, RepoPath: repo,
		})
		if err != nil {
			return err
		}
		ad, _ := reg.Get("mock")
		h, err := ad.StartRun(runCtx, domain.AgentRunRequest{
			RunID: run.ID, TaskID: task.ID, WorkDir: ws.WorktreePath, Prompt: "edit",
			Metadata: map[string]string{
				"delay_ms":    "50",
				"write_files": `{"` + task.Key + `.txt":"from ` + task.Key + `"}`,
			},
		})
		if err != nil {
			return err
		}
		for range h.Events() {
		}
		if _, err := h.Wait(); err != nil {
			return err
		}
		diff, err := wm.CaptureDiff(runCtx, ws)
		if err != nil || len(diff.Files) != 1 {
			t.Fatalf("CaptureDiff failed for %s: %v files=%d", task.Key, err, len(diff.Files))
		}
		run.WorkspaceID = ws.ID
		run.Status = domain.RunSucceeded
		run.DiffArtifactSHA = diff.ArtifactSHA
		return db.UpdateRun(runCtx, run)
	})
	if err != nil {
		t.Fatalf("RunDAG failed: %v", err)
	}
	if maxSeen < 2 {
		t.Fatalf("expected 2 concurrent worktree runs, got %d", maxSeen)
	}

	// 3. 10-node Workflow execution.
	wfDef := domain.WorkflowDefinition{
		SchemaVersion: "1.0",
		Name:          "ten-node-e2e",
		Nodes: []domain.WorkflowNode{
			{ID: "n1", Type: domain.NodeTrigger},
			{ID: "n2", Type: domain.NodeCapabilityResolver, Config: map[string]string{"capabilities": "code"}},
			{ID: "n3", Type: domain.NodeTask, Config: map[string]string{"title": "Prepare"}},
			{ID: "n4", Type: domain.NodeParallelMerge},
			{ID: "n5", Type: domain.NodeAgent, Config: map[string]string{"agent_id": "mock", "prompt": "do work", "write_files": `{"wf.txt":"ok"}`}},
			{ID: "n6", Type: domain.NodeCondition, Config: map[string]string{"expr": "exists:last_agent_summary"}},
			{ID: "n7", Type: domain.NodeVerification},
			{ID: "n8", Type: domain.NodeGitOperation, Config: map[string]string{"operation": "capture_diff"}},
			{ID: "n9", Type: domain.NodeApproval, Config: map[string]string{"reason": "approve wf"}},
			{ID: "n10", Type: domain.NodeEnd},
		},
		Edges: []domain.WorkflowEdge{
			{Source: "n1", Target: "n2"}, {Source: "n2", Target: "n3"}, {Source: "n3", Target: "n4"},
			{Source: "n4", Target: "n5"}, {Source: "n5", Target: "n6"}, {Source: "n6", Target: "n7"},
			{Source: "n7", Target: "n8"}, {Source: "n8", Target: "n9"}, {Source: "n9", Target: "n10"},
		},
	}
	engine := orchestrator.NewWorkflowEngine(db, bus, reg, wm, nil, 2)
	wfEx, err := engine.Execute(ctx, proj, "", wfDef, nil)
	if err != nil || wfEx.Status != domain.ExecutionPaused {
		t.Fatalf("expected 10-node workflow paused at approval gate: status=%s err=%v", wfEx.Status, err)
	}
	cp, err := db.GetWorkflowCheckpoint(ctx, wfEx.ID)
	if err != nil || cp.PausedNodeID != "n9" {
		t.Fatalf("expected workflow checkpoint at n9, got %+v err=%v", cp, err)
	}

	// 4. Crash recovery (ADR-006): simulate orphaned running run with real partial file.
	crashTask, _ := db.CreateTask(ctx, domain.Task{
		ProjectID: proj.ID, ExecutionID: parEx.ID, Key: "crash", Title: "Interrupted", Status: domain.TaskRunning,
	})
	now := time.Now().UTC()
	crashRun, _ := db.CreateRun(ctx, domain.Run{
		ProjectID: proj.ID, ExecutionID: parEx.ID, TaskID: crashTask.ID, AgentID: "mock", Status: domain.RunRunning, StartedAt: &now,
	})
	crashWS, err := wm.CreateWorktree(ctx, domain.CreateWorktreeRequest{
		ProjectID: proj.ID, RunID: crashRun.ID, TaskSlug: "crash", RepoPath: repo,
	})
	if err != nil {
		t.Fatalf("crash CreateWorktree: %v", err)
	}
	partialFile := filepath.Join(crashWS.WorktreePath, "partial.txt")
	if err := os.WriteFile(partialFile, []byte("unsaved work\n"), 0o600); err != nil {
		t.Fatalf("write partial: %v", err)
	}

	rec := orchestrator.NewRecoveryService(db, bus, wm)
	count, err := rec.RecoverInterruptedRuns(ctx)
	if err != nil || count < 1 {
		t.Fatalf("RecoverInterruptedRuns = %d err=%v, want >= 1", count, err)
	}
	gotRun, _ := db.GetRun(ctx, crashRun.ID)
	if gotRun.Status != domain.RunInterrupted {
		t.Fatalf("expected run interrupted, got %s", gotRun.Status)
	}
	gotTask, _ := db.GetTask(ctx, crashTask.ID)
	if gotTask.Status != domain.TaskNeedsApproval {
		t.Fatalf("expected task needs_approval, got %s", gotTask.Status)
	}
	if _, err := os.Stat(partialFile); err != nil {
		t.Fatalf("expected partial worktree file preserved after crash recovery: %v", err)
	}
}
