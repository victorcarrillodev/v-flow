import { describe, expect, it } from "vitest";
import {
	computeAutoLayout,
	NODE_CATALOG,
	parseWorkflowYAML,
	reactFlowToWorkflow,
	serializeWorkflowYAML,
	workflowToReactFlow,
} from "./index.js";
import type { WorkflowSchema } from "./types.js";

describe("workflow-schema bidirectional converter", () => {
	it("round-trips all 10 node types without leaking React Flow fields", () => {
		const original: WorkflowSchema = {
			schema_version: "1.0",
			name: "Ten Node Demo",
			nodes: NODE_CATALOG.map((entry, idx) => ({
				id: `n${idx + 1}`,
				type: entry.type,
				label: entry.label,
				config: { ...entry.defaultConfig },
			})),
			edges: NODE_CATALOG.slice(0, -1).map((_, idx) => ({
				id: `e${idx + 1}`,
				source: `n${idx + 1}`,
				target: `n${idx + 2}`,
			})),
			layout: { n1: { x: 100, y: 200 } },
		};

		const rf = workflowToReactFlow(original);
		expect(rf.nodes).toHaveLength(10);
		expect(rf.nodes[0]?.position).toEqual({ x: 100, y: 200 });

		const back = reactFlowToWorkflow(rf.nodes, rf.edges, { name: original.name });
		expect(back.schema_version).toBe("1.0");
		expect(back.nodes).toHaveLength(10);
		expect(back.edges).toHaveLength(9);
		expect(back.layout?.n1).toEqual({ x: 100, y: 200 });
		expect("position" in (back.nodes[0] as unknown as Record<string, unknown>)).toBe(false);

		const yamlText = serializeWorkflowYAML(back);
		const reparsed = parseWorkflowYAML(yamlText);
		expect(reparsed.name).toBe("Ten Node Demo");
		expect(reparsed.nodes).toHaveLength(10);
	});

	it("rejects invalid node types in YAML", () => {
		expect(() =>
			parseWorkflowYAML(`
schema_version: "1.0"
name: bad
nodes:
  - id: n1
    type: invalid_node
edges: []
`),
		).toThrow(/Unsupported node type/);
	});

	it("rejects duplicate node IDs and malformed edges in YAML", () => {
		expect(() =>
			parseWorkflowYAML(`
schema_version: "1.0"
name: dup-ids
nodes:
  - id: n1
    type: trigger
  - id: n1
    type: end
edges: []
`),
		).toThrow(/Duplicate workflow node id/);

		expect(() =>
			parseWorkflowYAML(`
schema_version: "1.0"
name: bad-edge
nodes:
  - id: n1
    type: trigger
edges:
  - source: n1
`),
		).toThrow(/requires non-empty string source and target/);
	});

	it("computes non-overlapping auto-layout for cyclic graphs and 3+ parallel nodes", () => {
		const schema: WorkflowSchema = {
			schema_version: "1.0",
			name: "Parallel + Cycle",
			nodes: [
				{ id: "n0", type: "trigger", label: "Start" },
				{ id: "p1", type: "task", label: "P1" },
				{ id: "p2", type: "task", label: "P2" },
				{ id: "p3", type: "task", label: "P3" },
				{ id: "p4", type: "task", label: "P4" },
				{ id: "c1", type: "agent", label: "Cycle A" },
				{ id: "c2", type: "agent", label: "Cycle B" },
			],
			edges: [
				{ source: "n0", target: "p1" },
				{ source: "n0", target: "p2" },
				{ source: "n0", target: "p3" },
				{ source: "n0", target: "p4" },
				{ source: "c1", target: "c2" },
				{ source: "c2", target: "c1" },
			],
		};
		const layout = computeAutoLayout(schema);
		expect(Object.keys(layout)).toHaveLength(7);
		const coords = new Set(Object.values(layout).map((pt) => `${pt.x},${pt.y}`));
		expect(coords.size).toBe(7);
	});

	it("lays out 10-node parallel + skip-edge DAG into <= 4 columns with centered lanes and skip clearance", () => {
		const schema: WorkflowSchema = {
			schema_version: "1.0",
			name: "Parallel + Skip",
			nodes: [
				{ id: "n1", type: "trigger", label: "Trigger" },
				{ id: "n2", type: "capability_resolver", label: "Caps" },
				{ id: "n3", type: "task", label: "Task" },
				{ id: "n4", type: "parallel_merge", label: "Merge" },
				{ id: "n5", type: "agent", label: "Agent" },
				{ id: "n6", type: "git_operation", label: "Diff" },
				{ id: "n7", type: "verification", label: "Verify" },
				{ id: "n8", type: "condition", label: "Check" },
				{ id: "n9", type: "approval", label: "Approve" },
				{ id: "n10", type: "end", label: "End" },
			],
			edges: [
				{ source: "n1", target: "n2" },
				{ source: "n1", target: "n3" },
				{ source: "n2", target: "n4" },
				{ source: "n3", target: "n4" },
				{ source: "n4", target: "n5" },
				{ source: "n5", target: "n6" },
				{ source: "n5", target: "n7" },
				{ source: "n6", target: "n8" },
				{ source: "n7", target: "n8" },
				{ source: "n8", target: "n9", condition: "true" },
				{ source: "n8", target: "n10", condition: "false" },
				{ source: "n9", target: "n10", condition: "approved" },
			],
		};

		const layout = computeAutoLayout(schema);
		expect(Object.keys(layout)).toHaveLength(10);
		const coords = new Set(Object.values(layout).map((pt) => `${pt.x},${pt.y}`));
		expect(coords.size).toBe(10);
		const xs = new Set(Object.values(layout).map((pt) => pt.x));
		expect(xs.size).toBeLessThanOrEqual(4);

		// Single-node column (n1) is vertically centered relative to 2-node parallel column (n2, n3).
		const n1Y = layout.n1?.y ?? 0;
		const n2Y = layout.n2?.y ?? 0;
		const n3Y = layout.n3?.y ?? 0;
		expect(n1Y).toBeGreaterThan(n2Y);
		expect(n1Y).toBeLessThan(n3Y);

		// Skipped intermediate node (n9) sits strictly above the midpoint of skip-edge endpoints (n8, n10).
		const n8Y = layout.n8?.y ?? 0;
		const n9Y = layout.n9?.y ?? 0;
		const n10Y = layout.n10?.y ?? 0;
		expect(n9Y).toBeLessThan((n8Y + n10Y) / 2);
	});
});
