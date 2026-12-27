package storage_test

import (
	"context"
	"errors"
	"path/filepath"
	"sync"
	"testing"

	"github.com/victorcarrillodev/v-flow/internal/domain"
	"github.com/victorcarrillodev/v-flow/internal/storage"
)

func TestSQLiteStorage_MigrationsWALAndCRUD(t *testing.T) {
	ctx := context.Background()
	dbPath := filepath.Join(t.TempDir(), "vflow.db")

	db, err := storage.Open(ctx, dbPath)
	if err != nil {
		t.Fatalf("storage.Open failed: %v", err)
	}
	defer db.Close()

	var journalMode string
	if err := db.SQL.QueryRowContext(ctx, "PRAGMA journal_mode").Scan(&journalMode); err != nil {
		t.Fatalf("pragma journal_mode: %v", err)
	}
	if journalMode != "wal" {
		t.Fatalf("expected WAL journal_mode, got %q", journalMode)
	}

	var fk int
	if err := db.SQL.QueryRowContext(ctx, "PRAGMA foreign_keys").Scan(&fk); err != nil {
		t.Fatalf("pragma foreign_keys: %v", err)
	}
	if fk != 1 {
		t.Fatalf("expected foreign_keys=1, got %d", fk)
	}

	proj, err := db.CreateProject(ctx, domain.Project{
		Name:          "demo",
		RepoPath:      "/tmp/demo",
		DefaultBranch: "main",
		DetectedStack: []string{"go", "ts"},
	})
	if err != nil {
		t.Fatalf("CreateProject: %v", err)
	}

	ex, err := db.CreateExecution(ctx, domain.Execution{
		ProjectID: proj.ID,
		Name:      "exec-1",
		Status:    domain.ExecutionRunning,
	})
	if err != nil {
		t.Fatalf("CreateExecution: %v", err)
	}

	task, err := db.CreateTask(ctx, domain.Task{
		ProjectID:   proj.ID,
		ExecutionID: ex.ID,
		Key:         "t1",
		Title:       "Implement authentication middleware",
		Prompt:      "Add bearer token verification",
		Status:      domain.TaskReady,
	})
	if err != nil {
		t.Fatalf("CreateTask: %v", err)
	}

	// Verify FTS5 trigger indexed the task.
	var hitID string
	err = db.SQL.QueryRowContext(ctx, "SELECT task_id FROM tasks_fts WHERE tasks_fts MATCH 'authentication'").Scan(&hitID)
	if err != nil {
		t.Fatalf("FTS5 query failed: %v", err)
	}
	if hitID != task.ID {
		t.Fatalf("got FTS5 task_id %q, want %q", hitID, task.ID)
	}

	// Verify events seq monotonicity & replay.
	e1, err := db.InsertEvent(ctx, domain.Event{ProjectID: proj.ID, Actor: "system", Type: "a"})
	if err != nil {
		t.Fatalf("InsertEvent 1: %v", err)
	}
	e2, err := db.InsertEvent(ctx, domain.Event{ProjectID: proj.ID, Actor: "system", Type: "b"})
	if err != nil {
		t.Fatalf("InsertEvent 2: %v", err)
	}
	if e2.Seq <= e1.Seq {
		t.Fatalf("expected monotonic seq, got %d -> %d", e1.Seq, e2.Seq)
	}
	replayed, err := db.ListEventsAfterSeq(ctx, e1.Seq, 10)
	if err != nil || len(replayed) != 1 || replayed[0].ID != e2.ID {
		t.Fatalf("unexpected replay result: %+v err=%v", replayed, err)
	}
}

func TestArtifactStore_RoundTripAndTraversalGuard(t *testing.T) {
	ctx := context.Background()
	store := storage.NewFileArtifactStore(t.TempDir())

	payload := []byte("diff --git a/a.go b/a.go\n+hello\n")
	rel, sha, err := store.Save(ctx, "proj-1", "run-1", "patch.diff", payload)
	if err != nil {
		t.Fatalf("Save failed: %v", err)
	}
	if len(sha) != 64 {
		t.Fatalf("expected 64-char sha256 hex, got %q", sha)
	}

	got, err := store.Read(ctx, rel)
	if err != nil {
		t.Fatalf("Read failed: %v", err)
	}
	if string(got) != string(payload) {
		t.Fatalf("artifact content mismatch")
	}

	if _, _, err := store.Save(ctx, "../escape", "run-1", "x", payload); !errors.Is(err, domain.ErrValidation) {
		t.Fatalf("expected ErrValidation for traversal projectID, got %v", err)
	}
	if _, err := store.Read(ctx, "../../etc/passwd"); !errors.Is(err, domain.ErrValidation) {
		t.Fatalf("expected ErrValidation for traversal Read, got %v", err)
	}
}

func TestStorageOpen_ConcurrentMigrationRaceFree(t *testing.T) {
	ctx := context.Background()
	tmp := t.TempDir()
	var wg sync.WaitGroup
	errs := make(chan error, 4)
	for i := 0; i < 4; i++ {
		wg.Add(1)
		go func(idx int) {
			defer wg.Done()
			dbPath := filepath.Join(tmp, string(rune('a'+idx))+".db")
			db, err := storage.Open(ctx, dbPath)
			if err != nil {
				errs <- err
				return
			}
			_ = db.Close()
		}(i)
	}
	wg.Wait()
	close(errs)
	for err := range errs {
		if err != nil {
			t.Fatalf("concurrent storage.Open failed: %v", err)
		}
	}
}
