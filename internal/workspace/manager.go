package workspace

import (
	"context"
	"fmt"
	"os"
	"path/filepath"
	"strings"

	"github.com/victorcarrillodev/v-flow/internal/domain"
)

// Store persists workspace records and verifies approvals before integration.
type Store interface {
	CreateWorkspace(ctx context.Context, ws domain.Workspace) (domain.Workspace, error)
	UpdateWorkspaceStatus(ctx context.Context, id, status string, filesChanged int) error
	GetApproval(ctx context.Context, id string) (domain.Approval, error)
}

// Manager implements domain.WorkspaceManager using isolated Git worktrees.
type Manager struct {
	worktreesDir string
	store        Store
	artifacts    domain.ArtifactStore
	redactor     domain.SecretRedactor
}

// NewManager creates a WorkspaceManager rooted at worktreesDir.
func NewManager(worktreesDir string, store Store, artifacts domain.ArtifactStore) *Manager {
	return &Manager{
		worktreesDir: filepath.Clean(worktreesDir),
		store:        store,
		artifacts:    artifacts,
	}
}

// SetRedactor configures secret redaction for captured diffs before artifact persistence.
func (m *Manager) SetRedactor(redactor domain.SecretRedactor) {
	m.redactor = redactor
}

// InspectRepo reads the current Git branch, HEAD commit, and dirty status without modifying the repo.
func (m *Manager) InspectRepo(ctx context.Context, repoPath string) (domain.RepoInspection, error) {
	cleanRepo := filepath.Clean(repoPath)
	top, err := runGit(ctx, cleanRepo, "rev-parse", "--show-toplevel")
	if err != nil {
		return domain.RepoInspection{}, fmt.Errorf("%w: not a git repository: %w", domain.ErrValidation, err)
	}
	repoRoot := strings.TrimSpace(top)

	head, err := runGit(ctx, repoRoot, "rev-parse", "HEAD")
	if err != nil {
		return domain.RepoInspection{}, fmt.Errorf("resolve HEAD: %w", err)
	}
	branch, err := runGit(ctx, repoRoot, "rev-parse", "--abbrev-ref", "HEAD")
	if err != nil {
		branch = "HEAD"
	}
	statusOut, err := runGit(ctx, repoRoot, "status", "--porcelain=v1")
	if err != nil {
		return domain.RepoInspection{}, fmt.Errorf("git status: %w", err)
	}

	var dirty []string
	for _, line := range strings.Split(strings.TrimRight(statusOut, "\n"), "\n") {
		if strings.TrimSpace(line) != "" {
			dirty = append(dirty, line)
		}
	}

	return domain.RepoInspection{
		RepoPath:   repoRoot,
		Branch:     strings.TrimSpace(branch),
		HeadCommit: strings.TrimSpace(head),
		IsDirty:    len(dirty) > 0,
		DirtyFiles: dirty,
	}, nil
}

// CreateWorktree enforces the Dirty Working Tree Guard and provisions an isolated worktree+branch.
func (m *Manager) CreateWorktree(ctx context.Context, req domain.CreateWorktreeRequest) (domain.Workspace, error) {
	info, err := m.InspectRepo(ctx, req.RepoPath)
	if err != nil {
		return domain.Workspace{}, err
	}
	// Constitution P5: never touch or bypass a dirty main tree without explicit decision.
	if info.IsDirty && !req.AllowDirtyFromHead {
		return domain.Workspace{}, fmt.Errorf("%w: %d uncommitted changes in %s", domain.ErrDirtyWorkingTree, len(info.DirtyFiles), info.RepoPath)
	}

	shortRun := sanitizeSlug(req.RunID)
	if len(shortRun) > 8 {
		shortRun = shortRun[:8]
	}
	branchName := fmt.Sprintf("vflow/%s-%s", sanitizeSlug(req.TaskSlug), shortRun)
	wtPath := filepath.Join(m.worktreesDir, sanitizeSlug(req.ProjectID), sanitizeSlug(req.RunID))

	if err := os.MkdirAll(filepath.Dir(wtPath), 0o700); err != nil {
		return domain.Workspace{}, fmt.Errorf("create worktree parent: %w", err)
	}

	if _, err := runGit(ctx, info.RepoPath, "worktree", "add", "-b", branchName, wtPath, "HEAD"); err != nil {
		return domain.Workspace{}, fmt.Errorf("create worktree: %w", err)
	}

	ws := domain.Workspace{
		ProjectID:    req.ProjectID,
		RunID:        req.RunID,
		RepoPath:     info.RepoPath,
		WorktreePath: wtPath,
		BranchName:   branchName,
		BaseCommit:   info.HeadCommit,
		Status:       "active",
	}
	if m.store != nil {
		saved, err := m.store.CreateWorkspace(ctx, ws)
		if err != nil {
			return domain.Workspace{}, err
		}
		ws = saved
	}
	return ws, nil
}

// CaptureDiff stages nothing permanently; it computes tracked + untracked unified diffs and stores the patch artifact.
func (m *Manager) CaptureDiff(ctx context.Context, ws domain.Workspace) (domain.DiffReport, error) {
	statusOut, err := runGit(ctx, ws.WorktreePath, "status", "--porcelain=v1", "-uall")
	if err != nil {
		return domain.DiffReport{}, fmt.Errorf("worktree status: %w", err)
	}

	numStatOut, _ := runGit(ctx, ws.WorktreePath, "diff", "--numstat", ws.BaseCommit)
	files := parseNumStat(numStatOut)
	seen := make(map[string]bool, len(files))
	for _, f := range files {
		seen[f.Path] = true
	}

	var patchBuilder strings.Builder
	trackedPatch, _ := runGit(ctx, ws.WorktreePath, "diff", ws.BaseCommit)
	patchBuilder.WriteString(trackedPatch)

	for _, line := range strings.Split(strings.TrimRight(statusOut, "\n"), "\n") {
		if strings.HasPrefix(line, "?? ") {
			rel := strings.TrimSpace(strings.TrimPrefix(line, "?? "))
			if !seen[rel] {
				full := filepath.Join(ws.WorktreePath, filepath.FromSlash(rel))
				info, statErr := os.Stat(full)
				if statErr != nil || info.IsDir() {
					continue
				}
				content, readErr := os.ReadFile(full) //nolint:gosec // Bounded inside worktree.
				addLines := 0
				if readErr == nil {
					addLines = strings.Count(string(content), "\n")
					if len(content) > 0 && !strings.HasSuffix(string(content), "\n") {
						addLines++
					}
					fmt.Fprintf(&patchBuilder, "\ndiff --git a/%s b/%s\nnew file mode 100644\n--- /dev/null\n+++ b/%s\n", rel, rel, rel)
					for _, l := range strings.Split(strings.TrimSuffix(string(content), "\n"), "\n") {
						fmt.Fprintf(&patchBuilder, "+%s\n", l)
					}
				}
				files = append(files, domain.DiffFileStat{Path: rel, Status: "added", Additions: addLines})
			}
		}
	}

	patch := patchBuilder.String()
	if m.redactor != nil {
		patch = m.redactor.Redact(patch)
	}
	report := domain.DiffReport{
		WorktreePath: ws.WorktreePath,
		BranchName:   ws.BranchName,
		BaseCommit:   ws.BaseCommit,
		Files:        files,
		Patch:        patch,
	}

	if m.artifacts != nil && len(patch) > 0 {
		_, sha, err := m.artifacts.Save(ctx, ws.ProjectID, ws.RunID, "patch.diff", []byte(patch))
		if err != nil {
			return report, err
		}
		report.ArtifactSHA = sha
	}
	if m.store != nil && ws.ID != "" {
		_ = m.store.UpdateWorkspaceStatus(ctx, ws.ID, ws.Status, len(files))
	}
	return report, nil
}

// Integrate applies a Run's isolated changes using the requested strategy.
// Constitution P5: requires an explicit approved ApprovalID.
func (m *Manager) Integrate(ctx context.Context, req domain.IntegrateRequest) (domain.IntegrationResult, error) {
	if req.ApprovalID == "" {
		return domain.IntegrationResult{}, fmt.Errorf("%w: approval_id is required to integrate changes", domain.ErrApprovalRequired)
	}
	if m.store != nil {
		app, err := m.store.GetApproval(ctx, req.ApprovalID)
		if err != nil {
			return domain.IntegrationResult{}, fmt.Errorf("%w: approval %s not found", domain.ErrApprovalRequired, req.ApprovalID)
		}
		if app.Status != domain.ApprovalApproved {
			return domain.IntegrationResult{}, fmt.Errorf("%w: approval %s status is %s", domain.ErrApprovalRequired, req.ApprovalID, app.Status)
		}
		if app.GateType != domain.GateIntegration {
			return domain.IntegrationResult{}, fmt.Errorf("%w: approval %s gate_type is %s, expected integration", domain.ErrApprovalRequired, req.ApprovalID, app.GateType)
		}
		if app.ProjectID != "" && req.Workspace.ProjectID != "" && app.ProjectID != req.Workspace.ProjectID {
			return domain.IntegrationResult{}, fmt.Errorf("%w: approval %s belongs to a different project", domain.ErrApprovalRequired, req.ApprovalID)
		}
		if app.RunID != "" && req.Workspace.RunID != "" && app.RunID != req.Workspace.RunID {
			return domain.IntegrationResult{}, fmt.Errorf("%w: approval %s belongs to a different run", domain.ErrApprovalRequired, req.ApprovalID)
		}
	}

	info, err := m.InspectRepo(ctx, req.Workspace.RepoPath)
	if err != nil {
		return domain.IntegrationResult{}, err
	}
	target := req.TargetBranch
	if target == "" {
		target = info.Branch
	}

	// Never mutate a dirty main repository working tree during integration (Constitution P5).
	if req.Mode != domain.IntegratePRBranch {
		if info.IsDirty {
			return domain.IntegrationResult{}, fmt.Errorf("%w: main repo has %d uncommitted change(s); clean or stash before integrating", domain.ErrDirtyWorkingTree, len(info.DirtyFiles))
		}
		if target != info.Branch {
			if _, err := runGit(ctx, req.Workspace.RepoPath, "checkout", target); err != nil {
				return domain.IntegrationResult{}, fmt.Errorf("checkout target branch %s: %w", target, err)
			}
		}
	}

	// Ensure worktree changes are committed on the isolated branch when needed.
	commitMsg := req.CommitMsg
	if commitMsg == "" {
		commitMsg = "vflow: apply changes from " + req.Workspace.BranchName
	}
	if err := m.commitWorktreeIfDirty(ctx, req.Workspace.WorktreePath, commitMsg); err != nil {
		return domain.IntegrationResult{}, err
	}

	markIntegrated := func(status string) {
		if m.store != nil && req.Workspace.ID != "" {
			_ = m.store.UpdateWorkspaceStatus(ctx, req.Workspace.ID, status, req.Workspace.FilesChanged)
		}
	}

	switch req.Mode {
	case domain.IntegratePRBranch:
		markIntegrated("pr_ready")
		return domain.IntegrationResult{
			Mode:       domain.IntegratePRBranch,
			BranchName: req.Workspace.BranchName,
			TargetRef:  target,
			Detail:     "branch ready for PR without modifying main working tree",
		}, nil

	case domain.IntegrateMerge:
		if _, err := runGit(ctx, req.Workspace.RepoPath, "merge", "--no-ff", "-m", commitMsg, req.Workspace.BranchName); err != nil {
			return domain.IntegrationResult{}, err
		}
		markIntegrated("integrated")
		sha, _ := runGit(ctx, req.Workspace.RepoPath, "rev-parse", "HEAD")
		return domain.IntegrationResult{
			Mode:       domain.IntegrateMerge,
			BranchName: req.Workspace.BranchName,
			TargetRef:  target,
			CommitSHA:  strings.TrimSpace(sha),
			Detail:     "merged isolated branch",
		}, nil

	case domain.IntegrateCherryPick:
		commitsOut, err := runGit(ctx, req.Workspace.RepoPath, "rev-list", "--reverse", req.Workspace.BaseCommit+".."+req.Workspace.BranchName)
		if err != nil {
			return domain.IntegrationResult{}, err
		}
		commits := strings.Fields(commitsOut)
		if len(commits) == 0 {
			return domain.IntegrationResult{Mode: domain.IntegrateCherryPick, BranchName: req.Workspace.BranchName, TargetRef: target, Detail: "no commits to cherry-pick"}, nil
		}
		args := append([]string{"cherry-pick"}, commits...)
		if _, err := runGit(ctx, req.Workspace.RepoPath, args...); err != nil {
			return domain.IntegrationResult{}, err
		}
		markIntegrated("integrated")
		sha, _ := runGit(ctx, req.Workspace.RepoPath, "rev-parse", "HEAD")
		return domain.IntegrationResult{
			Mode:       domain.IntegrateCherryPick,
			BranchName: req.Workspace.BranchName,
			TargetRef:  target,
			CommitSHA:  strings.TrimSpace(sha),
			Detail:     fmt.Sprintf("cherry-picked %d commit(s)", len(commits)),
		}, nil

	case domain.IntegratePatch:
		patch, err := runGit(ctx, req.Workspace.RepoPath, "diff", req.Workspace.BaseCommit+".."+req.Workspace.BranchName)
		if err != nil {
			return domain.IntegrationResult{}, err
		}
		if strings.TrimSpace(patch) == "" {
			return domain.IntegrationResult{Mode: domain.IntegratePatch, BranchName: req.Workspace.BranchName, TargetRef: target, Detail: "empty patch"}, nil
		}
		patchFile := filepath.Join(os.TempDir(), "vflow-patch-"+sanitizeSlug(req.Workspace.RunID)+".diff")
		if err := os.WriteFile(patchFile, []byte(patch), 0o600); err != nil {
			return domain.IntegrationResult{}, err
		}
		defer func() { _ = os.Remove(patchFile) }()
		if _, err := runGit(ctx, req.Workspace.RepoPath, "apply", "--check", patchFile); err != nil {
			return domain.IntegrationResult{}, err
		}
		if _, err := runGit(ctx, req.Workspace.RepoPath, "apply", patchFile); err != nil {
			return domain.IntegrationResult{}, err
		}
		markIntegrated("integrated")
		return domain.IntegrationResult{
			Mode:       domain.IntegratePatch,
			BranchName: req.Workspace.BranchName,
			TargetRef:  target,
			Detail:     "applied patch cleanly",
		}, nil

	default:
		return domain.IntegrationResult{}, fmt.Errorf("%w: unsupported integration mode %q", domain.ErrValidation, req.Mode)
	}
}

// CleanupWorktree removes an isolated worktree strictly inside the managed worktrees directory.
func (m *Manager) CleanupWorktree(ctx context.Context, ws domain.Workspace) error {
	cleanWT := filepath.Clean(ws.WorktreePath)
	prefix := filepath.Clean(m.worktreesDir) + string(os.PathSeparator)
	if !strings.HasPrefix(cleanWT, prefix) {
		return fmt.Errorf("%w: refusing to remove unmanaged path %q", domain.ErrValidation, ws.WorktreePath)
	}
	if _, err := runGit(ctx, ws.RepoPath, "worktree", "remove", "--force", cleanWT); err != nil {
		return err
	}
	if m.store != nil && ws.ID != "" {
		_ = m.store.UpdateWorkspaceStatus(ctx, ws.ID, "cleaned", ws.FilesChanged)
	}
	return nil
}

func (m *Manager) commitWorktreeIfDirty(ctx context.Context, wtPath, msg string) error {
	status, err := runGit(ctx, wtPath, "status", "--porcelain=v1")
	if err != nil {
		return err
	}
	if strings.TrimSpace(status) == "" {
		return nil
	}
	if _, err := runGit(ctx, wtPath, "add", "-A"); err != nil {
		return err
	}
	_, err = runGit(ctx, wtPath, "-c", "user.name=V-Flow", "-c", "user.email=vflow@local", "commit", "-m", msg)
	return err
}
