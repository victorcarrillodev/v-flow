import { dump, load } from "js-yaml";
import type {
	NodeLayout,
	NodeType,
	RFEdge,
	RFNode,
	WorkflowEdge,
	WorkflowNode,
	WorkflowSchema,
} from "./types.js";

const VALID_NODE_TYPES = new Set<NodeType>([
	"trigger",
	"agent",
	"task",
	"condition",
	"parallel_merge",
	"capability_resolver",
	"approval",
	"verification",
	"git_operation",
	"end",
]);

export function workflowToReactFlow(schema: WorkflowSchema): { nodes: RFNode[]; edges: RFEdge[] } {
	const auto = computeAutoLayout(schema);
	const nodes: RFNode[] = schema.nodes.map((n) => {
		const pos = schema.layout?.[n.id] ?? auto[n.id] ?? { x: 0, y: 0 };
		return {
			id: n.id,
			type: "vflow",
			position: { x: pos.x, y: pos.y },
			data: {
				nodeType: n.type,
				label: n.label ?? n.id,
				config: { ...(n.config ?? {}) },
			},
		};
	});

	const edges: RFEdge[] = schema.edges.map((e, i) => ({
		id: e.id ?? `e-${e.source}-${e.target}-${i}`,
		source: e.source,
		target: e.target,
		label: e.condition,
	}));

	return { nodes, edges };
}

export function reactFlowToWorkflow(
	nodes: RFNode[],
	edges: RFEdge[],
	meta: { name: string; description?: string },
): WorkflowSchema {
	const layout: Record<string, NodeLayout> = {};
	const wfNodes: WorkflowNode[] = nodes.map((n) => {
		layout[n.id] = { x: Math.round(n.position.x), y: Math.round(n.position.y) };
		const node: WorkflowNode = {
			id: n.id,
			type: n.data.nodeType,
			label: n.data.label,
		};
		if (Object.keys(n.data.config).length > 0) {
			node.config = { ...n.data.config };
		}
		return node;
	});

	const wfEdges: WorkflowEdge[] = edges.map((e) => {
		const edge: WorkflowEdge = { id: e.id, source: e.source, target: e.target };
		if (typeof e.label === "string" && e.label.trim() !== "") {
			edge.condition = e.label.trim();
		}
		return edge;
	});

	const schema: WorkflowSchema = {
		schema_version: "1.0",
		name: meta.name,
		nodes: wfNodes,
		edges: wfEdges,
		layout,
	};
	if (meta.description) schema.description = meta.description;
	return schema;
}

export function computeAutoLayout(schema: WorkflowSchema): Record<string, NodeLayout> {
	const layout: Record<string, NodeLayout> = {};
	const inDeg = new Map<string, number>();
	const adj = new Map<string, string[]>();
	for (const n of schema.nodes) {
		inDeg.set(n.id, 0);
		adj.set(n.id, []);
	}
	for (const e of schema.edges) {
		inDeg.set(e.target, (inDeg.get(e.target) ?? 0) + 1);
		adj.get(e.source)?.push(e.target);
	}
	const level = new Map<string, number>();
	const queue: string[] = [];
	for (const [id, deg] of inDeg.entries()) {
		if (deg === 0) {
			level.set(id, 0);
			queue.push(id);
		}
	}
	while (queue.length > 0) {
		const curr = queue.shift();
		if (!curr) break;
		const currLv = level.get(curr) ?? 0;
		for (const nxt of adj.get(curr) ?? []) {
			level.set(nxt, Math.max(level.get(nxt) ?? 0, currLv + 1));
			const nextDeg = (inDeg.get(nxt) ?? 1) - 1;
			inDeg.set(nxt, nextDeg);
			if (nextDeg === 0) queue.push(nxt);
		}
	}
	const colCounts = new Map<number, number>();
	for (const n of schema.nodes) {
		const rawLevel = level.get(n.id) ?? 0;
		const col = rawLevel % 5;
		const rowBand = Math.floor(rawLevel / 5);
		const row = colCounts.get(rawLevel) ?? 0;
		colCounts.set(rawLevel, row + 1);
		layout[n.id] = { x: col * 240 + 40, y: (rowBand * 2 + row) * 130 + 60 };
	}
	return layout;
}

export function serializeWorkflowYAML(schema: WorkflowSchema): string {
	return dump(schema, { noRefs: true, lineWidth: 100 });
}

export function parseWorkflowYAML(raw: string): WorkflowSchema {
	const parsed: unknown = load(raw);
	if (typeof parsed !== "object" || parsed === null) {
		throw new Error("Workflow YAML must define an object");
	}
	const obj = parsed as Record<string, unknown>;
	if (obj.schema_version !== "1.0") {
		throw new Error('Workflow schema_version must be "1.0"');
	}
	if (typeof obj.name !== "string" || obj.name.trim() === "") {
		throw new Error("Workflow name is required");
	}
	if (!Array.isArray(obj.nodes) || obj.nodes.length === 0) {
		throw new Error("Workflow must contain at least one node");
	}
	for (const rawNode of obj.nodes) {
		if (typeof rawNode !== "object" || rawNode === null) {
			throw new Error("Invalid workflow node entry");
		}
		const n = rawNode as Record<string, unknown>;
		if (typeof n.id !== "string" || typeof n.type !== "string") {
			throw new Error("Each node requires string id and type");
		}
		if (!VALID_NODE_TYPES.has(n.type as NodeType)) {
			throw new Error(`Unsupported node type: ${n.type}`);
		}
	}
	return obj as unknown as WorkflowSchema;
}
