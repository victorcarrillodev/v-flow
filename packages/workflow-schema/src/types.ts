export type NodeType =
	| "trigger"
	| "agent"
	| "task"
	| "condition"
	| "parallel_merge"
	| "capability_resolver"
	| "approval"
	| "verification"
	| "git_operation"
	| "end";

export interface WorkflowNode {
	id: string;
	type: NodeType;
	label?: string;
	config?: Record<string, string>;
}

export interface WorkflowEdge {
	id?: string;
	source: string;
	target: string;
	condition?: string;
}

export interface NodeLayout {
	x: number;
	y: number;
}

export interface WorkflowSchema {
	schema_version: "1.0";
	name: string;
	description?: string;
	nodes: WorkflowNode[];
	edges: WorkflowEdge[];
	layout?: Record<string, NodeLayout>;
}

export interface RFNodeData extends Record<string, unknown> {
	nodeType: NodeType;
	label: string;
	config: Record<string, string>;
	runStatus?: string;
}

export interface RFNode {
	id: string;
	type: "vflow";
	position: { x: number; y: number };
	data: RFNodeData;
}

export interface RFEdge {
	id: string;
	source: string;
	target: string;
	label?: string;
}

export interface NodeCatalogEntry {
	type: NodeType;
	label: string;
	category: string;
	colorVar: string;
	defaultConfig: Record<string, string>;
}

export const NODE_CATALOG: NodeCatalogEntry[] = [
	{
		type: "trigger",
		label: "Trigger",
		category: "Control",
		colorVar: "var(--vf-running)",
		defaultConfig: {},
	},
	{
		type: "agent",
		label: "Agent",
		category: "Execution",
		colorVar: "var(--vf-accent)",
		defaultConfig: { agent_id: "mock", prompt: "Implement change" },
	},
	{
		type: "task",
		label: "Task",
		category: "Execution",
		colorVar: "var(--vf-running)",
		defaultConfig: { title: "New task" },
	},
	{
		type: "condition",
		label: "Condition",
		category: "Control",
		colorVar: "var(--vf-approval)",
		defaultConfig: { expr: "exists:last_agent_summary" },
	},
	{
		type: "parallel_merge",
		label: "Parallel / Merge",
		category: "Control",
		colorVar: "var(--vf-verifying)",
		defaultConfig: {},
	},
	{
		type: "capability_resolver",
		label: "Capability Resolver",
		category: "Governance",
		colorVar: "var(--vf-verifying)",
		defaultConfig: { capabilities: "code" },
	},
	{
		type: "approval",
		label: "Approval / Human Input",
		category: "Governance",
		colorVar: "var(--vf-approval)",
		defaultConfig: { reason: "Review before continuing" },
	},
	{
		type: "verification",
		label: "Verification",
		category: "Quality",
		colorVar: "var(--vf-succeeded)",
		defaultConfig: {},
	},
	{
		type: "git_operation",
		label: "Git Operation",
		category: "Workspace",
		colorVar: "var(--vf-interrupted)",
		defaultConfig: { operation: "capture_diff" },
	},
	{
		type: "end",
		label: "End",
		category: "Control",
		colorVar: "var(--vf-succeeded)",
		defaultConfig: {},
	},
];
