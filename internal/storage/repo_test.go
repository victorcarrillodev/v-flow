package storage_test

import (
	"context"
	"errors"
	"path/filepath"
	"testing"

	"github.com/victorcarrillodev/v-flow/internal/domain"
	"github.com/victorcarrillodev/v-flow/internal/storage"
)

func openTestDB(t *testing.T) *storage.DB {
	t.Helper()
	db, err := storage.Open(context.Background(), filepath.Join(t.TempDir(), "repo.db"))
	if err != nil {
		t.Fatalf("storage.Open: %v", err)
	}
	t.Cleanup(func() { _ = db.Close() })
	return db
}

func TestDB_WorkflowCheckpointRoundTrip(t *testing.T) {
	ctx := context.Background()
	db := openTestDB(t)

	proj, err := db.CreateProject(ctx, domain.Project{Name: "p", RepoPath: t.TempDir(), DefaultBranch: "main"})
	if err != nil {
		t.Fatalf("CreateProject: %v", err)
	}
	ex, err := db.CreateExecution(ctx, domain.Execution{ProjectID: proj.ID, Name: "ex", Status: domain.ExecutionPaused})
	if err != nil {
		t.Fatalf("CreateExecution: %v", err)
	}

	if _, err := db.GetWorkflowCheckpoint(ctx, ex.ID); !errors.Is(err, domain.ErrNotFound) {
		t.Fatalf("expected ErrNotFound for missing checkpoint, got %v", err)
	}

	cp := domain.WorkflowCheckpoint{
		ExecutionID:  ex.ID,
		Completed:    map[string]bool{"n1": true},
		Skipped:      map[string]bool{"n2": true},
		EdgeActive:   map[string]bool{"e1": true},
		Vars:         map[string]string{"branch": "main"},
		NodeRuns:     map[string]string{"n1": "run-1"},
		PausedNodeID: "n3",
		ApprovalID:   "app-1",
	}
	if err := db.UpsertWorkflowCheckpoint(ctx, cp); err != nil {
		t.Fatalf("UpsertWorkflowCheckpoint: %v", err)
	}

	got, err := db.GetWorkflowCheckpoint(ctx, ex.ID)
	if err != nil {
		t.Fatalf("GetWorkflowCheckpoint: %v", err)
	}
	if !got.Completed["n1"] || !got.Skipped["n2"] || !got.EdgeActive["e1"] ||
		got.Vars["branch"] != "main" || got.NodeRuns["n1"] != "run-1" ||
		got.PausedNodeID != "n3" || got.ApprovalID != "app-1" {
		t.Fatalf("checkpoint mismatch: %+v", got)
	}

	// Upsert updates existing checkpoint in place.
	cp.Completed["n3"] = true
	cp.PausedNodeID = ""
	if err := db.UpsertWorkflowCheckpoint(ctx, cp); err != nil {
		t.Fatalf("UpsertWorkflowCheckpoint update: %v", err)
	}
	got, err = db.GetWorkflowCheckpoint(ctx, ex.ID)
	if err != nil || !got.Completed["n3"] || got.PausedNodeID != "" {
		t.Fatalf("updated checkpoint mismatch: %+v err=%v", got, err)
	}

	if err := db.DeleteWorkflowCheckpoint(ctx, ex.ID); err != nil {
		t.Fatalf("DeleteWorkflowCheckpoint: %v", err)
	}
	if _, err := db.GetWorkflowCheckpoint(ctx, ex.ID); !errors.Is(err, domain.ErrNotFound) {
		t.Fatalf("expected ErrNotFound after delete, got %v", err)
	}
}

func TestDB_QueriesAndBindingsRoundTrip(t *testing.T) {
	ctx := context.Background()
	db := openTestDB(t)

	proj, err := db.CreateProject(ctx, domain.Project{Name: "p", RepoPath: t.TempDir(), DefaultBranch: "main"})
	if err != nil {
		t.Fatalf("CreateProject: %v", err)
	}
	if _, err := db.CreateWorkflow(ctx, domain.Workflow{
		ProjectID: proj.ID, Name: "wf", SchemaVersion: "1.0", DefinitionYAML: "schema_version: \"1.0\"\nname: wf\n",
	}); err != nil {
		t.Fatalf("CreateWorkflow: %v", err)
	}
	if wfs, err := db.ListWorkflows(ctx, proj.ID); err != nil || len(wfs) != 1 {
		t.Fatalf("ListWorkflows: len=%d err=%v", len(wfs), err)
	}

	ex, err := db.CreateExecution(ctx, domain.Execution{ProjectID: proj.ID, Name: "ex", Status: domain.ExecutionRunning})
	if err != nil {
		t.Fatalf("CreateExecution: %v", err)
	}
	if exs, err := db.ListExecutions(ctx, proj.ID); err != nil || len(exs) != 1 {
		t.Fatalf("ListExecutions: len=%d err=%v", len(exs), err)
	}

	t1, err := db.CreateTask(ctx, domain.Task{ProjectID: proj.ID, ExecutionID: ex.ID, Key: "t1", Title: "T1", Status: domain.TaskReady})
	if err != nil {
		t.Fatalf("CreateTask t1: %v", err)
	}
	t2, err := db.CreateTask(ctx, domain.Task{ProjectID: proj.ID, ExecutionID: ex.ID, Key: "t2", Title: "T2", Status: domain.TaskDraft})
	if err != nil {
		t.Fatalf("CreateTask t2: %v", err)
	}
	if err := db.AddTaskDependency(ctx, t2.ID, t1.ID); err != nil {
		t.Fatalf("AddTaskDependency: %v", err)
	}
	deps, err := db.ListTaskDependencies(ctx, ex.ID)
	if err != nil || len(deps) != 1 || deps[0].TaskID != t2.ID || deps[0].DependsOnID != t1.ID {
		t.Fatalf("ListTaskDependencies: %+v err=%v", deps, err)
	}

	capItem, err := db.UpsertCapability(ctx, domain.Capability{
		ProjectID: proj.ID, Category: "skill", Name: "lint", Scope: "project", Ecosystem: "vflow",
		SourcePath: "/tmp/SKILL.md", TrustStatus: domain.TrustTrusted, ContentSHA256: "abc",
	})
	if err != nil {
		t.Fatalf("UpsertCapability: %v", err)
	}
	if _, err := db.CreateCapabilityBinding(ctx, domain.CapabilityBinding{
		CapabilityID: capItem.ID, TargetType: "project", TargetID: proj.ID, Enabled: true,
	}); err != nil {
		t.Fatalf("CreateCapabilityBinding: %v", err)
	}
	if bindings, err := db.ListCapabilityBindings(ctx, capItem.ID); err != nil || len(bindings) != 1 || !bindings[0].Enabled {
		t.Fatalf("ListCapabilityBindings: %+v err=%v", bindings, err)
	}

	if _, err := db.UpsertPolicy(ctx, domain.Policy{
		Scope: "global", Name: "default", AutonomyMode: domain.AutonomySupervised, RulesJSON: "{}",
	}); err != nil {
		t.Fatalf("UpsertPolicy: %v", err)
	}
	if pols, err := db.ListPolicies(ctx); err != nil || len(pols) != 1 {
		t.Fatalf("ListPolicies: len=%d err=%v", len(pols), err)
	}

	if _, err := db.InsertEvent(ctx, domain.Event{ProjectID: proj.ID, Actor: "system", Type: "ping"}); err != nil {
		t.Fatalf("InsertEvent: %v", err)
	}
	if evs, err := db.ListRecentEvents(ctx, 10); err != nil || len(evs) != 1 {
		t.Fatalf("ListRecentEvents: len=%d err=%v", len(evs), err)
	}

	if _, err := db.InsertAuditLog(ctx, domain.AuditLog{
		ProjectID: proj.ID, Actor: "user:local", Resource: "project:" + proj.ID, Action: "create", PolicyDecision: "allow", Result: "ok",
	}); err != nil {
		t.Fatalf("InsertAuditLog: %v", err)
	}
	if logs, err := db.ListAuditLogs(ctx, proj.ID, 10); err != nil || len(logs) != 1 {
		t.Fatalf("ListAuditLogs: len=%d err=%v", len(logs), err)
	}
}
