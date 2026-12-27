import type { WorkflowSchema } from "@vflow/workflow-schema";

export const DEFAULT_WORKFLOW: WorkflowSchema = {
	schema_version: "1.0",
	name: "MVP 10-Node Workflow",
	nodes: [
		{ id: "n1", type: "trigger", label: "Manual Trigger", config: { event: "manual" } },
		{
			id: "n2",
			type: "capability_resolver",
			label: "Resolve Capabilities",
			config: { capabilities: "code" },
		},
		{ id: "n3", type: "task", label: "Plan Task", config: { title: "Implement change" } },
		{ id: "n4", type: "parallel_merge", label: "Sync Setup", config: {} },
		{
			id: "n5",
			type: "agent",
			label: "Execute Agent",
			config: { agent_id: "mock", prompt: "Implement change" },
		},
		{
			id: "n6",
			type: "git_operation",
			label: "Capture Diff",
			config: { operation: "capture_diff" },
		},
		{
			id: "n7",
			type: "verification",
			label: "Verify Checks",
			config: { levels: "static,unit" },
		},
		{
			id: "n8",
			type: "condition",
			label: "Checks Passed?",
			config: { expr: "verification_status == passed" },
		},
		{
			id: "n9",
			type: "approval",
			label: "Human Merge Gate",
			config: { reason: "Review diff before merge" },
		},
		{ id: "n10", type: "end", label: "Complete", config: {} },
	],
	edges: [
		{ id: "e1", source: "n1", target: "n2" },
		{ id: "e2", source: "n1", target: "n3" },
		{ id: "e3", source: "n2", target: "n4" },
		{ id: "e4", source: "n3", target: "n4" },
		{ id: "e5", source: "n4", target: "n5" },
		{ id: "e6", source: "n5", target: "n6" },
		{ id: "e7", source: "n5", target: "n7" },
		{ id: "e8", source: "n6", target: "n8" },
		{ id: "e9", source: "n7", target: "n8" },
		{ id: "e10", source: "n8", target: "n9", condition: "true" },
		{ id: "e11", source: "n8", target: "n10", condition: "false" },
		{ id: "e12", source: "n9", target: "n10", condition: "approved" },
	],
};
