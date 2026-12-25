import type {
	Agent,
	Approval,
	DiffReport,
	DirectoryListResponse,
	DomainEvent,
	Project,
	VerificationReport,
} from "@vflow/api-client";
import type { WorkflowSchema } from "@vflow/workflow-schema";

export const MOCK_PROJECTS: Project[] = [
	{
		id: "proj-vflow-01",
		name: "v-flow",
		repo_path: "/home/vic/proyectos/v-flow",
		default_branch: "main",
		detected_stack: ["go", "typescript", "react", "tauri"],
		created_at: "2026-12-20T10:00:00Z",
		updated_at: "2026-12-25T09:15:00Z",
	},
	{
		id: "proj-api-02",
		name: "core-payments",
		repo_path: "/home/vic/proyectos/core-payments",
		default_branch: "main",
		detected_stack: ["go", "sqlite"],
		created_at: "2026-12-21T14:20:00Z",
		updated_at: "2026-12-24T18:40:00Z",
	},
];

export const MOCK_AGENTS: Agent[] = [
	{
		id: "mock",
		name: "Deterministic Mock",
		adapter_type: "mock",
		binary_path: "builtin://mock",
		version: "1.0.0",
		available: true,
		healthy: true,
		network_required: false,
		capabilities: ["plan", "code", "verify"],
	},
	{
		id: "claude",
		name: "Claude Code CLI",
		adapter_type: "claude",
		binary_path: "/usr/local/bin/claude",
		version: "2.1.4",
		available: true,
		healthy: true,
		network_required: true,
		capabilities: ["plan", "code", "refactor", "mcp"],
	},
	{
		id: "codex",
		name: "Codex CLI",
		adapter_type: "codex",
		binary_path: "/usr/local/bin/codex",
		version: "0.9.1",
		available: true,
		healthy: false,
		health_detail: "OPENAI_API_KEY env:// reference is not set in current session.",
		network_required: true,
		capabilities: ["code", "patch"],
	},
	{
		id: "antigravity",
		name: "Antigravity CLI",
		adapter_type: "antigravity",
		binary_path: "/home/vic/.local/bin/agy",
		version: "1.6.4",
		available: true,
		healthy: true,
		network_required: true,
		capabilities: ["code", "plan", "stream-json"],
	},
];

export const MOCK_APPROVALS: Approval[] = [
	{
		id: "app-int-98a1c2",
		project_id: "proj-vflow-01",
		execution_id: "exec-4410",
		task_id: "task-210",
		run_id: "run-7f31b890",
		gate_type: "integration",
		status: "pending",
		risk_level: "high",
		reason: "Merge isolated worktree branch vflow/tokens-audit-7f31 into main",
		payload: {
			allowed_actions: "merge, cherry_pick, patch",
			branch: "vflow/tokens-audit-7f31",
		},
		created_at: "2026-12-25T10:05:00Z",
		updated_at: "2026-12-25T10:05:00Z",
	},
	{
		id: "app-cap-31f9b0",
		project_id: "proj-vflow-01",
		gate_type: "capability_trust",
		status: "approved",
		risk_level: "medium",
		reason: "Trust discovered MCP server fs-mcp-server (SHA 7f41e822)",
		decision_by: "vic",
		created_at: "2026-12-25T09:30:00Z",
		updated_at: "2026-12-25T09:42:00Z",
	},
];

export const MOCK_DIRECTORIES: DirectoryListResponse = {
	current_path: "/home/vic/proyectos",
	parent_path: "/home/vic",
	entries: [
		{ name: "v-flow", path: "/home/vic/proyectos/v-flow", is_git_repo: true },
		{ name: "core-payments", path: "/home/vic/proyectos/core-payments", is_git_repo: true },
		{ name: "notes-archive", path: "/home/vic/proyectos/notes-archive", is_git_repo: false },
	],
};

export const MOCK_EVENTS: DomainEvent[] = [
	{
		seq: 101,
		id: "evt-101",
		timestamp: "2026-12-25T10:01:00Z",
		project_id: "proj-vflow-01",
		run_id: "run-7f31b890",
		actor: "scheduler",
		type: "run.started",
		payload: { message: "Worktree created at vflow/tokens-audit-7f31" },
	},
	{
		seq: 102,
		id: "evt-102",
		timestamp: "2026-12-25T10:01:12Z",
		project_id: "proj-vflow-01",
		run_id: "run-7f31b890",
		actor: "agent:claude",
		type: "tool.invoked",
		payload: { message: "Updated semantic tokens in packages/ui/src/tokens.css" },
	},
	{
		seq: 103,
		id: "evt-103",
		timestamp: "2026-12-25T10:01:35Z",
		project_id: "proj-vflow-01",
		run_id: "run-7f31b890",
		actor: "verifier",
		type: "verification.completed",
		payload: { message: "2/3 checks passed (security check flagged warning)" },
	},
	{
		seq: 104,
		id: "evt-104",
		timestamp: "2026-12-25T10:01:40Z",
		project_id: "proj-vflow-01",
		run_id: "run-7f31b890",
		actor: "policy",
		type: "approval.requested",
		payload: { message: "Human gate required before integrating into main" },
	},
];

export const MOCK_DIFF: DiffReport = {
	worktree_path: "/home/vic/.local/share/vflow/worktrees/proj-vflow-01/run-7f31b890",
	branch_name: "vflow/tokens-audit-7f31",
	base_commit: "a41c9f02",
	files: [
		{ path: "internal/domain/task.go", status: "modified", additions: 2, deletions: 1 },
		{ path: "packages/ui/src/tokens.css", status: "modified", additions: 3, deletions: 1 },
	],
	patch: `diff --git a/internal/domain/task.go b/internal/domain/task.go
index 8a1b2c3..9d4e5f6 100644
--- a/internal/domain/task.go
+++ b/internal/domain/task.go
@@ -12,6 +12,7 @@ type Task struct {
 	ID     string
 	Title  string
-	Status string
+	Status TaskStatus
+	SHA256 string
 }
diff --git a/packages/ui/src/tokens.css b/packages/ui/src/tokens.css
index 1122334..5566778 100644
--- a/packages/ui/src/tokens.css
+++ b/packages/ui/src/tokens.css
@@ -88,4 +88,6 @@
-	--vf-border: rgba(148, 163, 184, 0.14);
+	--vf-border: rgba(148, 163, 184, 0.16);
+	--vf-highlight-top: inset 0 1px 0 rgba(255, 255, 255, 0.045);
 }`,
};

export const MOCK_REPORT: VerificationReport = {
	id: "ver-9910",
	project_id: "proj-vflow-01",
	run_id: "run-7f31b890",
	task_id: "task-210",
	status: "partial",
	summary: "2/3 verification checks passed",
	checks: [
		{
			level: "static",
			name: "Biome check",
			command: "bun run check",
			exit_code: 0,
			passed: true,
			duration_ms: 412,
			log_summary: "Checked 48 files with 0 errors.",
		},
		{
			level: "unit",
			name: "Domain tests",
			command: "go test -race ./internal/domain",
			exit_code: 0,
			passed: true,
			duration_ms: 184,
			log_summary: "ok vflow/internal/domain 0.184s",
		},
		{
			level: "security",
			name: "Secret scan",
			command: "vflow verify --level security",
			exit_code: 1,
			passed: false,
			duration_ms: 63,
			log_summary: "Review requested for new env:// reference in config.yaml",
		},
	],
};

export const MOCK_MINI_WORKFLOW: WorkflowSchema = {
	schema_version: "1.0",
	name: "Studio Preview Pipeline",
	nodes: [
		{ id: "n1", type: "trigger", label: "Manual Trigger", config: { event: "manual" } },
		{
			id: "n2",
			type: "capability_resolver",
			label: "Resolve Skills",
			config: { capabilities: "code,mcp" },
		},
		{
			id: "n3",
			type: "agent",
			label: "Implement Task",
			config: { agent_id: "claude", prompt: "Implement differentiated workflow nodes" },
		},
		{
			id: "n4",
			type: "git_operation",
			label: "Capture Diff",
			config: { operation: "capture_diff" },
		},
		{ id: "n5", type: "verification", label: "Run Checks", config: { levels: "static,unit" } },
		{
			id: "n6",
			type: "condition",
			label: "Checks Passed?",
			config: { expr: "report.status == passed" },
		},
		{
			id: "n7",
			type: "approval",
			label: "Merge Gate",
			config: { reason: "Review diff before merge" },
		},
		{ id: "n8", type: "end", label: "Complete", config: {} },
	],
	edges: [
		{ id: "e1", source: "n1", target: "n2" },
		{ id: "e2", source: "n2", target: "n3" },
		{ id: "e3", source: "n3", target: "n4" },
		{ id: "e4", source: "n4", target: "n5" },
		{ id: "e5", source: "n5", target: "n6", condition: "passed" },
		{ id: "e6", source: "n6", target: "n7", condition: "true" },
		{ id: "e7", source: "n7", target: "n8", condition: "approved" },
	],
	layout: {
		n1: { x: 24, y: 50 },
		n2: { x: 290, y: 38 },
		n3: { x: 580, y: 24 },
		n4: { x: 880, y: 36 },
		n5: { x: 24, y: 204 },
		n6: { x: 310, y: 204 },
		n7: { x: 600, y: 196 },
		n8: { x: 890, y: 196 },
	},
};
