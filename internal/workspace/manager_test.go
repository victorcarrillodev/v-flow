package workspace_test

import (
	"context"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"strings"
	"testing"

	"github.com/victorcarrillodev/v-flow/internal/domain"
	"github.com/victorcarrillodev/v-flow/internal/storage"
	"github.com/victorcarrillodev/v-flow/internal/workspace"
)

func initTestRepo(t *testing.T) string {
	t.Helper()
	dir := t.TempDir()
	cmds := [][]string{
		{"git", "init", "-b", "main"},
		{"git", "config", "user.name", "Test"},
		{"git", "config", "user.email", "test@local"},
	}
	for _, c := range cmds {
		cmd := exec.Command(c[0], c[1:]...)
		cmd.Dir = dir
		if out, err := cmd.CombinedOutput(); err != nil {
			t.Fatalf("%v failed: %v (%s)", c, err, out)
		}
	}
	if err := os.WriteFile(filepath.Join(dir, "README.md"), []byte("# init\n"), 0o600); err != nil {
		t.Fatalf("write README: %v", err)
	}
	for _, c := range [][]string{{"git", "add", "."}, {"git", "commit", "-m", "init"}} {
		cmd := exec.Command(c[0], c[1:]...)
		cmd.Dir = dir
		if out, err := cmd.CombinedOutput(); err != nil {
			t.Fatalf("%v failed: %v (%s)", c, err, out)
		}
	}
	return dir
}

func TestWorkspaceManager_DirtyGuardDiffAndIntegrations(t *testing.T) {
	ctx := context.Background()
	tmp := t.TempDir()
	repo := initTestRepo(t)

	db, err := storage.Open(ctx, filepath.Join(tmp, "ws.db"))
	if err != nil {
		t.Fatalf("storage.Open: %v", err)
	}
	defer db.Close()

	proj, err := db.CreateProject(ctx, domain.Project{Name: "repo", RepoPath: repo})
	if err != nil {
		t.Fatalf("CreateProject: %v", err)
	}
	art := storage.NewFileArtifactStore(filepath.Join(tmp, "artifacts"))
	mgr := workspace.NewManager(filepath.Join(tmp, "worktrees"), db, art)

	// Dirty tree guard refuses without explicit decision.
	dirtyFile := filepath.Join(repo, "README.md")
	if err := os.WriteFile(dirtyFile, []byte("# dirty local\n"), 0o600); err != nil {
		t.Fatalf("dirty write: %v", err)
	}
	if _, err := mgr.CreateWorktree(ctx, domain.CreateWorktreeRequest{
		ProjectID: proj.ID, RunID: "run-dirty", TaskSlug: "feat", RepoPath: repo,
	}); !errors.Is(err, domain.ErrDirtyWorkingTree) {
		t.Fatalf("expected ErrDirtyWorkingTree, got %v", err)
	}

	// Clean up dirty file for clean integration tests.
	if err := os.WriteFile(dirtyFile, []byte("# init\n"), 0o600); err != nil {
		t.Fatalf("restore write: %v", err)
	}

	ws, err := mgr.CreateWorktree(ctx, domain.CreateWorktreeRequest{
		ProjectID: proj.ID, RunID: "run-12345678", TaskSlug: "add-feature", RepoPath: repo,
	})
	if err != nil {
		t.Fatalf("CreateWorktree: %v", err)
	}
	if err := os.WriteFile(filepath.Join(ws.WorktreePath, "feature.txt"), []byte("hello worktree\n"), 0o600); err != nil {
		t.Fatalf("write feature: %v", err)
	}

	diff, err := mgr.CaptureDiff(ctx, ws)
	if err != nil {
		t.Fatalf("CaptureDiff: %v", err)
	}
	if len(diff.Files) != 1 || !strings.Contains(diff.Patch, "+hello worktree") || len(diff.ArtifactSHA) != 64 {
		t.Fatalf("unexpected diff report: %+v", diff)
	}

	// Integration MUST fail without approval.
	if _, err := mgr.Integrate(ctx, domain.IntegrateRequest{
		Workspace: ws, Mode: domain.IntegrateMerge,
	}); !errors.Is(err, domain.ErrApprovalRequired) {
		t.Fatalf("expected ErrApprovalRequired without approval, got %v", err)
	}

	// Create and approve gate.
	app, err := db.CreateApproval(ctx, domain.Approval{
		ProjectID: proj.ID, GateType: domain.GateIntegration, Reason: "merge feature",
	})
	if err != nil {
		t.Fatalf("CreateApproval: %v", err)
	}
	if _, err := db.DecideApproval(ctx, app.ID, domain.ApprovalApproved, "user:vic", "ok", "merge"); err != nil {
		t.Fatalf("DecideApproval: %v", err)
	}

	res, err := mgr.Integrate(ctx, domain.IntegrateRequest{
		Workspace: ws, Mode: domain.IntegrateMerge, ApprovalID: app.ID,
	})
	if err != nil {
		t.Fatalf("Integrate(merge): %v", err)
	}
	if res.CommitSHA == "" {
		t.Fatalf("expected commit sha on merge, got %+v", res)
	}
	if _, err := os.Stat(filepath.Join(repo, "feature.txt")); err != nil {
		t.Fatalf("expected feature.txt merged into main repo: %v", err)
	}
	if err := mgr.CleanupWorktree(ctx, ws); err != nil {
		t.Fatalf("CleanupWorktree: %v", err)
	}
}

func TestWorkspaceManager_AllowDirtyFromHeadAndOtherModes(t *testing.T) {
	ctx := context.Background()
	tmp := t.TempDir()
	repo := initTestRepo(t)

	db, err := storage.Open(ctx, filepath.Join(tmp, "ws2.db"))
	if err != nil {
		t.Fatalf("storage.Open: %v", err)
	}
	defer db.Close()

	proj, _ := db.CreateProject(ctx, domain.Project{Name: "repo2", RepoPath: repo})
	mgr := workspace.NewManager(filepath.Join(tmp, "worktrees"), db, nil)

	// AllowDirtyFromHead proceeds without touching main working tree.
	dirtyFile := filepath.Join(repo, "README.md")
	if err := os.WriteFile(dirtyFile, []byte("# user dirty\n"), 0o600); err != nil {
		t.Fatalf("write dirty: %v", err)
	}
	ws, err := mgr.CreateWorktree(ctx, domain.CreateWorktreeRequest{
		ProjectID: proj.ID, RunID: "run-pr-1234", TaskSlug: "pr-branch", RepoPath: repo, AllowDirtyFromHead: true,
	})
	if err != nil {
		t.Fatalf("CreateWorktree(AllowDirtyFromHead): %v", err)
	}
	gotDirty, _ := os.ReadFile(dirtyFile)
	if string(gotDirty) != "# user dirty\n" {
		t.Fatalf("main working tree was modified: %q", string(gotDirty))
	}

	app, _ := db.CreateApproval(ctx, domain.Approval{ProjectID: proj.ID, GateType: domain.GateIntegration, Reason: "ok"})
	_, _ = db.DecideApproval(ctx, app.ID, domain.ApprovalApproved, "user:vic", "ok", "")

	// PR branch mode leaves main untouched.
	if err := os.WriteFile(filepath.Join(ws.WorktreePath, "pr.txt"), []byte("pr\n"), 0o600); err != nil {
		t.Fatalf("write pr.txt: %v", err)
	}
	prRes, err := mgr.Integrate(ctx, domain.IntegrateRequest{Workspace: ws, Mode: domain.IntegratePRBranch, ApprovalID: app.ID})
	if err != nil || prRes.BranchName == "" {
		t.Fatalf("IntegratePRBranch failed: %+v err=%v", prRes, err)
	}
	_ = mgr.CleanupWorktree(ctx, ws)

	// Restore clean repo for patch & cherry-pick tests.
	if err := os.WriteFile(dirtyFile, []byte("# init\n"), 0o600); err != nil {
		t.Fatalf("restore README: %v", err)
	}

	wsCP, err := mgr.CreateWorktree(ctx, domain.CreateWorktreeRequest{
		ProjectID: proj.ID, RunID: "run-cp-5678", TaskSlug: "cherry", RepoPath: repo,
	})
	if err != nil {
		t.Fatalf("CreateWorktree cp: %v", err)
	}
	if err := os.WriteFile(filepath.Join(wsCP.WorktreePath, "cp.txt"), []byte("cp\n"), 0o600); err != nil {
		t.Fatalf("write cp.txt: %v", err)
	}
	if _, err := mgr.Integrate(ctx, domain.IntegrateRequest{Workspace: wsCP, Mode: domain.IntegrateCherryPick, ApprovalID: app.ID}); err != nil {
		t.Fatalf("IntegrateCherryPick: %v", err)
	}
	if _, err := os.Stat(filepath.Join(repo, "cp.txt")); err != nil {
		t.Fatalf("expected cp.txt after cherry-pick: %v", err)
	}
	_ = mgr.CleanupWorktree(ctx, wsCP)

	wsPatch, err := mgr.CreateWorktree(ctx, domain.CreateWorktreeRequest{
		ProjectID: proj.ID, RunID: "run-pt-9999", TaskSlug: "patch", RepoPath: repo,
	})
	if err != nil {
		t.Fatalf("CreateWorktree patch: %v", err)
	}
	if err := os.WriteFile(filepath.Join(wsPatch.WorktreePath, "pt.txt"), []byte("pt\n"), 0o600); err != nil {
		t.Fatalf("write pt.txt: %v", err)
	}
	if _, err := mgr.Integrate(ctx, domain.IntegrateRequest{Workspace: wsPatch, Mode: domain.IntegratePatch, ApprovalID: app.ID}); err != nil {
		t.Fatalf("IntegratePatch: %v", err)
	}
	if _, err := os.Stat(filepath.Join(repo, "pt.txt")); err != nil {
		t.Fatalf("expected pt.txt after patch: %v", err)
	}
	_ = mgr.CleanupWorktree(ctx, wsPatch)
}

func TestWorkspaceManager_CaptureDiffSkipsSymlinkAndRejectsReintegration(t *testing.T) {
	ctx := context.Background()
	repo := initTestRepo(t)
	tmp := t.TempDir()
	db, err := storage.Open(ctx, filepath.Join(tmp, "test.db"))
	if err != nil {
		t.Fatalf("open db: %v", err)
	}
	defer func() { _ = db.Close() }()

	proj, _ := db.CreateProject(ctx, domain.Project{
		ID: "proj-sym", Name: "sym", RepoPath: repo, DefaultBranch: "main",
	})
	app, _ := db.CreateApproval(ctx, domain.Approval{
		ID: "app-sym", ProjectID: proj.ID, GateType: domain.GateIntegration, Status: domain.ApprovalApproved,
	})
	art := storage.NewFileArtifactStore(filepath.Join(tmp, "artifacts"))
	mgr := workspace.NewManager(filepath.Join(tmp, "worktrees"), db, art)
	ws, err := mgr.CreateWorktree(ctx, domain.CreateWorktreeRequest{
		ProjectID: proj.ID, RunID: "run-sym-1", TaskSlug: "sym", RepoPath: repo,
	})
	if err != nil {
		t.Fatalf("CreateWorktree: %v", err)
	}

	// Create a regular file AND a symlink pointing to an external secret file.
	extSecret := filepath.Join(t.TempDir(), "secret.txt")
	_ = os.WriteFile(extSecret, []byte("TOP_SECRET_VALUE\n"), 0o600)
	_ = os.Symlink(extSecret, filepath.Join(ws.WorktreePath, "leak.lnk"))
	_ = os.WriteFile(filepath.Join(ws.WorktreePath, "safe.txt"), []byte("safe\n"), 0o600)

	diff, err := mgr.CaptureDiff(ctx, ws)
	if err != nil {
		t.Fatalf("CaptureDiff: %v", err)
	}
	if strings.Contains(diff.Patch, "TOP_SECRET_VALUE") {
		t.Fatalf("CaptureDiff followed symlink target: %s", diff.Patch)
	}
	if !strings.Contains(diff.Patch, "safe.txt") {
		t.Fatalf("expected safe.txt in diff, got: %s", diff.Patch)
	}

	if _, err := mgr.Integrate(ctx, domain.IntegrateRequest{Workspace: ws, Mode: domain.IntegrateMerge, ApprovalID: app.ID}); err != nil {
		t.Fatalf("first Integrate: %v", err)
	}
	ws.Status = "integrated"
	if _, err := mgr.Integrate(ctx, domain.IntegrateRequest{Workspace: ws, Mode: domain.IntegrateMerge, ApprovalID: app.ID}); !errors.Is(err, domain.ErrConflict) {
		t.Fatalf("expected ErrConflict on re-integration, got %v", err)
	}
}

func TestReadProjectConfig_RejectsSymlinkEscape(t *testing.T) {
	repo := initTestRepo(t)
	outside := filepath.Join(t.TempDir(), "secret.txt")
	_ = os.WriteFile(outside, []byte("SECRET_KEY=123\n"), 0o600)
	_ = os.MkdirAll(filepath.Join(repo, ".vflow"), 0o700)
	_ = os.Symlink(outside, filepath.Join(repo, ".vflow", "config.yaml"))

	if _, _, err := workspace.ReadProjectConfig(repo); !errors.Is(err, domain.ErrValidation) {
		t.Fatalf("expected ErrValidation for symlinked config.yaml, got %v", err)
	}
}
