package domain

import "context"

// SecretRedactor scrubs plaintext secrets from logs, events, and artifacts.
type SecretRedactor interface {
	Redact(input string) string
}

// EventSubscriber receives live domain events published to the EventBus.
type EventSubscriber interface {
	Events() <-chan Event
	Close()
}

// EventBus persists ordered domain events and streams them to live subscribers.
type EventBus interface {
	Publish(ctx context.Context, evt Event) (Event, error)
	Subscribe(buffer int) EventSubscriber
	ReplayAfter(ctx context.Context, afterSeq int64, limit int) ([]Event, error)
}

// AgentDescriptor declares an adapter's honest capabilities and metadata.
type AgentDescriptor struct {
	ID              string
	Name            string
	AdapterType     string
	Version         string
	NetworkRequired bool
	Capabilities    []string
}

// DetectResult reports whether an agent binary is available on the host.
type DetectResult struct {
	Available  bool
	BinaryPath string
	Version    string
	Detail     string
}

// HealthResult reports the outcome of a non-destructive adapter health check.
type HealthResult struct {
	Healthy bool
	Detail  string
}

// AgentRunRequest specifies a single execution invocation for an AgentAdapter.
type AgentRunRequest struct {
	RunID          string
	TaskID         string
	WorkDir        string
	Prompt         string
	Mode           string // "execute" or "plan"
	EnvAllowlist   []string
	ExtraEnv       map[string]string
	TimeoutSeconds int
	Metadata       map[string]string
}

// AgentEvent represents a normalized streaming event emitted by an AgentAdapter.
type AgentEvent struct {
	Type          string // "stdout", "stderr", "tool", "progress", "metrics", "result", "error"
	Message       string
	InputTokens   int
	OutputTokens  int
	TotalTokens   int
	EstimatedCost float64
}

// AgentRunHandle represents a running agent execution.
type AgentRunHandle interface {
	Events() <-chan AgentEvent
	Wait() (AgentRunResult, error)
	Cancel(ctx context.Context) error
}

// AgentRunResult summarizes the outcome of an agent run attempt.
type AgentRunResult struct {
	ExitCode      int
	Summary       string
	InputTokens   int
	OutputTokens  int
	TotalTokens   int
	EstimatedCost float64
}

// AgentAdapter is the provider-agnostic port for all CLI and mock agent runners.
type AgentAdapter interface {
	Detect(ctx context.Context) (DetectResult, error)
	Describe() AgentDescriptor
	ValidateConfig(cfg map[string]string) error
	StartRun(ctx context.Context, req AgentRunRequest) (AgentRunHandle, error)
	HealthCheck(ctx context.Context) (HealthResult, error)
}

// RepoInspection captures the read-only Git state of a project repository.
type RepoInspection struct {
	RepoPath   string
	Branch     string
	HeadCommit string
	IsDirty    bool
	DirtyFiles []string
}

// CreateWorktreeRequest configures isolated worktree creation for a Run.
type CreateWorktreeRequest struct {
	ProjectID          string
	RunID              string
	TaskSlug           string
	RepoPath           string
	AllowDirtyFromHead bool
}

// DiffFileStat describes per-file change counts inside a worktree.
type DiffFileStat struct {
	Path      string `json:"path"`
	Status    string `json:"status"`
	Additions int    `json:"additions"`
	Deletions int    `json:"deletions"`
}

// DiffReport holds the captured unified patch and file statistics for a Run.
type DiffReport struct {
	WorktreePath string         `json:"worktree_path"`
	BranchName   string         `json:"branch_name"`
	BaseCommit   string         `json:"base_commit"`
	Files        []DiffFileStat `json:"files"`
	Patch        string         `json:"patch"`
	ArtifactSHA  string         `json:"artifact_sha,omitempty"`
}

// IntegrationMode enumerates supported controlled Git integration strategies.
type IntegrationMode string

const (
	IntegrateMerge      IntegrationMode = "merge"
	IntegrateCherryPick IntegrationMode = "cherry_pick"
	IntegratePatch      IntegrationMode = "patch"
	IntegratePRBranch   IntegrationMode = "pr_branch"
)

// IntegrateRequest requests controlled integration of a Run's worktree branch.
type IntegrateRequest struct {
	Workspace    Workspace
	TargetBranch string
	Mode         IntegrationMode
	ApprovalID   string
	CommitMsg    string
}

// IntegrationResult summarizes what an integration operation did.
type IntegrationResult struct {
	Mode       IntegrationMode `json:"mode"`
	BranchName string          `json:"branch_name"`
	TargetRef  string          `json:"target_ref"`
	CommitSHA  string          `json:"commit_sha,omitempty"`
	Detail     string          `json:"detail"`
}

// WorkspaceManager isolates Runs in Git worktrees and guards dirty working trees.
type WorkspaceManager interface {
	InspectRepo(ctx context.Context, repoPath string) (RepoInspection, error)
	CreateWorktree(ctx context.Context, req CreateWorktreeRequest) (Workspace, error)
	CaptureDiff(ctx context.Context, ws Workspace) (DiffReport, error)
	Integrate(ctx context.Context, req IntegrateRequest) (IntegrationResult, error)
	CleanupWorktree(ctx context.Context, ws Workspace) error
}

// ArtifactStore persists large logs, diffs, and reports with SHA-256 digests.
type ArtifactStore interface {
	Save(ctx context.Context, projectID, runID, name string, data []byte) (relPath string, sha256Hex string, err error)
	Read(ctx context.Context, relPath string) ([]byte, error)
}

// VerificationRunner runs independent checks over a Run's isolated worktree.
type VerificationRunner interface {
	Verify(ctx context.Context, task Task, ws Workspace, diff DiffReport) (VerificationReport, error)
}
