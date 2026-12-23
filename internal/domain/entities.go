package domain

import "time"

// Project represents a registered local Git repository managed by V-Flow.
type Project struct {
	ID            string    `json:"id"`
	Name          string    `json:"name"`
	RepoPath      string    `json:"repo_path"`
	DefaultBranch string    `json:"default_branch"`
	DetectedStack []string  `json:"detected_stack"`
	ConfigJSON    string    `json:"config_json,omitempty"`
	CreatedAt     time.Time `json:"created_at"`
	UpdatedAt     time.Time `json:"updated_at"`
}

// Workflow represents a versioned declarative DAG template.
type Workflow struct {
	ID             string             `json:"id"`
	ProjectID      string             `json:"project_id"`
	Name           string             `json:"name"`
	Description    string             `json:"description,omitempty"`
	SchemaVersion  string             `json:"schema_version"`
	DefinitionYAML string             `json:"definition_yaml"`
	Definition     WorkflowDefinition `json:"definition"`
	Version        int                `json:"version"`
	CreatedAt      time.Time          `json:"created_at"`
	UpdatedAt      time.Time          `json:"updated_at"`
}

// Execution is a concrete run instance of a workflow or ad-hoc task graph.
type Execution struct {
	ID          string            `json:"id"`
	ProjectID   string            `json:"project_id"`
	WorkflowID  string            `json:"workflow_id,omitempty"`
	Name        string            `json:"name"`
	Status      ExecutionStatus   `json:"status"`
	Variables   map[string]string `json:"variables,omitempty"`
	ErrorMsg    string            `json:"error_msg,omitempty"`
	StartedAt   *time.Time        `json:"started_at,omitempty"`
	CompletedAt *time.Time        `json:"completed_at,omitempty"`
	CreatedAt   time.Time         `json:"created_at"`
	UpdatedAt   time.Time         `json:"updated_at"`
}

// Task is an executable unit of work inside an Execution.
type Task struct {
	ID                 string            `json:"id"`
	ProjectID          string            `json:"project_id"`
	ExecutionID        string            `json:"execution_id"`
	NodeID             string            `json:"node_id,omitempty"`
	Key                string            `json:"key"`
	Title              string            `json:"title"`
	Description        string            `json:"description,omitempty"`
	Prompt             string            `json:"prompt,omitempty"`
	AcceptanceCriteria []string          `json:"acceptance_criteria,omitempty"`
	Status             TaskStatus        `json:"status"`
	Priority           int               `json:"priority"`
	AssignedAgentID    string            `json:"assigned_agent_id,omitempty"`
	RequiredCaps       []string          `json:"required_caps,omitempty"`
	MaxRetries         int               `json:"max_retries"`
	RetryCount         int               `json:"retry_count"`
	TimeoutSeconds     int               `json:"timeout_seconds"`
	Metadata           map[string]string `json:"metadata,omitempty"`
	CreatedAt          time.Time         `json:"created_at"`
	UpdatedAt          time.Time         `json:"updated_at"`
}

// TaskDependency represents a directed DAG edge (TaskID depends on DependsOnID).
type TaskDependency struct {
	TaskID      string `json:"task_id"`
	DependsOnID string `json:"depends_on_id"`
}

// Run records a single execution attempt of a Task by an Agent in a Workspace.
type Run struct {
	ID              string     `json:"id"`
	ProjectID       string     `json:"project_id"`
	ExecutionID     string     `json:"execution_id"`
	TaskID          string     `json:"task_id"`
	AgentID         string     `json:"agent_id"`
	WorkspaceID     string     `json:"workspace_id,omitempty"`
	Attempt         int        `json:"attempt"`
	Status          RunStatus  `json:"status"`
	AgentSummary    string     `json:"agent_summary,omitempty"`
	ErrorMsg        string     `json:"error_msg,omitempty"`
	InputTokens     int        `json:"input_tokens"`
	OutputTokens    int        `json:"output_tokens"`
	TotalTokens     int        `json:"total_tokens"`
	EstimatedCost   float64    `json:"estimated_cost_usd"`
	DiffArtifactSHA string     `json:"diff_artifact_sha,omitempty"`
	StartedAt       *time.Time `json:"started_at,omitempty"`
	CompletedAt     *time.Time `json:"completed_at,omitempty"`
	CreatedAt       time.Time  `json:"created_at"`
	UpdatedAt       time.Time  `json:"updated_at"`
}

// Agent describes a detected or configured agent adapter instance.
type Agent struct {
	ID              string            `json:"id"`
	Name            string            `json:"name"`
	AdapterType     string            `json:"adapter_type"`
	BinaryPath      string            `json:"binary_path,omitempty"`
	Version         string            `json:"version,omitempty"`
	Available       bool              `json:"available"`
	Healthy         bool              `json:"healthy"`
	HealthDetail    string            `json:"health_detail,omitempty"`
	NetworkRequired bool              `json:"network_required"`
	Capabilities    []string          `json:"capabilities"`
	Config          map[string]string `json:"config,omitempty"`
	LastCheckedAt   *time.Time        `json:"last_checked_at,omitempty"`
	CreatedAt       time.Time         `json:"created_at"`
	UpdatedAt       time.Time         `json:"updated_at"`
}

// Capability represents a discovered Skill, Project Skill, Hook, MCP, Rule, Tool, or Extension.
type Capability struct {
	ID            string            `json:"id"`
	ProjectID     string            `json:"project_id,omitempty"`
	Name          string            `json:"name"`
	Category      string            `json:"category"`
	Scope         string            `json:"scope"`
	Ecosystem     string            `json:"ecosystem"`
	SourcePath    string            `json:"source_path"`
	ContentSHA256 string            `json:"content_sha256"`
	TrustStatus   TrustStatus       `json:"trust_status"`
	Permissions   []string          `json:"permissions,omitempty"`
	Metadata      map[string]string `json:"metadata,omitempty"`
	CreatedAt     time.Time         `json:"created_at"`
	UpdatedAt     time.Time         `json:"updated_at"`
}

// CapabilityBinding links a trusted capability to a scope target (project, agent, task).
type CapabilityBinding struct {
	ID           string    `json:"id"`
	CapabilityID string    `json:"capability_id"`
	TargetType   string    `json:"target_type"`
	TargetID     string    `json:"target_id"`
	Enabled      bool      `json:"enabled"`
	CreatedAt    time.Time `json:"created_at"`
}

// Workspace tracks an isolated Git worktree and branch created for a Run.
type Workspace struct {
	ID           string    `json:"id"`
	ProjectID    string    `json:"project_id"`
	RunID        string    `json:"run_id"`
	RepoPath     string    `json:"repo_path"`
	WorktreePath string    `json:"worktree_path"`
	BranchName   string    `json:"branch_name"`
	BaseCommit   string    `json:"base_commit"`
	Status       string    `json:"status"`
	FilesChanged int       `json:"files_changed"`
	CreatedAt    time.Time `json:"created_at"`
	UpdatedAt    time.Time `json:"updated_at"`
}

// VerificationCheck records the result of a single deterministic check command.
type VerificationCheck struct {
	Level      string `json:"level"`
	Name       string `json:"name"`
	Command    string `json:"command"`
	ExitCode   int    `json:"exit_code"`
	Passed     bool   `json:"passed"`
	DurationMs int64  `json:"duration_ms"`
	LogSummary string `json:"log_summary,omitempty"`
}

// VerificationReport stores independent verification evidence separate from agent claims.
type VerificationReport struct {
	ID          string              `json:"id"`
	ProjectID   string              `json:"project_id"`
	RunID       string              `json:"run_id"`
	TaskID      string              `json:"task_id"`
	Status      string              `json:"status"`
	Checks      []VerificationCheck `json:"checks"`
	Summary     string              `json:"summary"`
	ArtifactSHA string              `json:"artifact_sha,omitempty"`
	CreatedAt   time.Time           `json:"created_at"`
}

// Policy defines deterministic governance rules at one of the 5 precedence scopes.
type Policy struct {
	ID           string       `json:"id"`
	Scope        string       `json:"scope"`
	TargetID     string       `json:"target_id,omitempty"`
	Name         string       `json:"name"`
	AutonomyMode AutonomyMode `json:"autonomy_mode"`
	RulesJSON    string       `json:"rules_json"`
	CreatedAt    time.Time    `json:"created_at"`
	UpdatedAt    time.Time    `json:"updated_at"`
}

// Approval represents a durable human-in-the-loop gate decision.
type Approval struct {
	ID           string            `json:"id"`
	ProjectID    string            `json:"project_id"`
	ExecutionID  string            `json:"execution_id,omitempty"`
	TaskID       string            `json:"task_id,omitempty"`
	RunID        string            `json:"run_id,omitempty"`
	GateType     ApprovalGateType  `json:"gate_type"`
	Status       ApprovalStatus    `json:"status"`
	RiskLevel    string            `json:"risk_level"`
	Reason       string            `json:"reason"`
	Payload      map[string]string `json:"payload,omitempty"`
	DecisionBy   string            `json:"decision_by,omitempty"`
	DecisionNote string            `json:"decision_note,omitempty"`
	ChosenOption string            `json:"chosen_option,omitempty"`
	DecidedAt    *time.Time        `json:"decided_at,omitempty"`
	CreatedAt    time.Time         `json:"created_at"`
	UpdatedAt    time.Time         `json:"updated_at"`
}

// Event is an ordered, persisted domain event streamed to clients via WebSocket.
type Event struct {
	Seq           int64             `json:"seq"`
	ID            string            `json:"id"`
	Timestamp     time.Time         `json:"timestamp"`
	ProjectID     string            `json:"project_id,omitempty"`
	ExecutionID   string            `json:"execution_id,omitempty"`
	TaskID        string            `json:"task_id,omitempty"`
	RunID         string            `json:"run_id,omitempty"`
	Actor         string            `json:"actor"`
	Type          string            `json:"type"`
	Payload       map[string]string `json:"payload,omitempty"`
	CorrelationID string            `json:"correlation_id,omitempty"`
}

// AuditLog is an immutable compliance record of policy decisions and state mutations.
type AuditLog struct {
	ID             string    `json:"id"`
	ProjectID      string    `json:"project_id,omitempty"`
	Actor          string    `json:"actor"`
	Resource       string    `json:"resource"`
	Action         string    `json:"action"`
	PolicyDecision string    `json:"policy_decision"`
	ApprovalID     string    `json:"approval_id,omitempty"`
	Result         string    `json:"result"`
	Detail         string    `json:"detail,omitempty"`
	CorrelationID  string    `json:"correlation_id,omitempty"`
	CreatedAt      time.Time `json:"created_at"`
}

// WorkflowCheckpoint persists paused workflow DAG state so human approvals can resume safely.
type WorkflowCheckpoint struct {
	ExecutionID  string
	Completed    map[string]bool
	Skipped      map[string]bool
	EdgeActive   map[string]bool
	Vars         map[string]string
	NodeRuns     map[string]string
	PausedNodeID string
	ApprovalID   string
	UpdatedAt    time.Time
}
