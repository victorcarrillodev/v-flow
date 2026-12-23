import { describe, expect, it } from "vitest";
import {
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
});
