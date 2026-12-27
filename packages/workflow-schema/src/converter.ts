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

const COLS_PER_BAND = 4;
const COL_PITCH = 304;
const ORIGIN_X = 40;
const ROW_PITCH = 132;
const BAND_GAP = 112;
const ORIGIN_Y = 24;

const NODE_ESTIMATED_HEIGHT: Record<NodeType, number> = {
	trigger: 64,
	end: 68,
	task: 88,
	capability_resolver: 92,
	parallel_merge: 92,
	verification: 94,
	condition: 96,
	git_operation: 98,
	approval: 98,
	agent: 114,
};

export function computeAutoLayout(schema: WorkflowSchema): Record<string, NodeLayout> {
	const layout: Record<string, NodeLayout> = {};
	const inDeg = new Map<string, number>();
	const adj = new Map<string, string[]>();
	const nodeById = new Map<string, WorkflowNode>();
	for (const n of schema.nodes) {
		inDeg.set(n.id, 0);
		adj.set(n.id, []);
		nodeById.set(n.id, n);
	}
	for (const e of schema.edges) {
		if (adj.has(e.source) && inDeg.has(e.target)) {
			inDeg.set(e.target, (inDeg.get(e.target) ?? 0) + 1);
			adj.get(e.source)?.push(e.target);
		}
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
	// Assign deterministic levels to any remaining cyclic nodes.
	const maxVisitedLv = Math.max(0, ...level.values());
	let cyclicOffset = 0;
	for (const n of schema.nodes) {
		if (!level.has(n.id)) {
			level.set(n.id, maxVisitedLv + 1 + Math.floor(cyclicOffset / 3));
			cyclicOffset++;
		}
	}

	const bandMaxRows = new Map<number, number>();
	const colBuckets = new Map<string, string[]>();
	const placement = new Map<string, { rowBand: number; col: number }>();

	for (const n of schema.nodes) {
		const rawLevel = level.get(n.id) ?? 0;
		const col = rawLevel % COLS_PER_BAND;
		const rowBand = Math.floor(rawLevel / COLS_PER_BAND);
		const key = `${rowBand}:${col}`;
		const bucket = colBuckets.get(key) ?? [];
		bucket.push(n.id);
		colBuckets.set(key, bucket);
		placement.set(n.id, { rowBand, col });
		bandMaxRows.set(rowBand, Math.max(bandMaxRows.get(rowBand) ?? 0, bucket.length));
	}

	const bandTop = new Map<number, number>();
	const bandHeight = new Map<number, number>();
	let accY = ORIGIN_Y;
	const maxBand = Math.max(0, ...bandMaxRows.keys());
	for (let b = 0; b <= maxBand; b++) {
		const rowsInBand = Math.max(1, bandMaxRows.get(b) ?? 1);
		const h = rowsInBand * ROW_PITCH;
		bandTop.set(b, accY);
		bandHeight.set(b, h);
		accY += h + BAND_GAP;
	}

	const laneCenterY = new Map<string, number>();
	for (const [key, bucket] of colBuckets.entries()) {
		const [bandStr] = key.split(":");
		const rowBand = Number(bandStr);
		const top = bandTop.get(rowBand) ?? ORIGIN_Y;
		const bHeight = bandHeight.get(rowBand) ?? ROW_PITCH;
		const colBlockHeight = bucket.length * ROW_PITCH;
		const colStartY = top + (bHeight - colBlockHeight) / 2;
		for (let i = 0; i < bucket.length; i++) {
			const id = bucket[i];
			if (id) {
				laneCenterY.set(id, colStartY + i * ROW_PITCH + ROW_PITCH / 2);
			}
		}
	}

	// Skip-edge clearance pass within the same band so bypass wires pass cleanly below intermediate nodes.
	const nudgedUp = new Set<string>();
	const nudgedDown = new Set<string>();
	for (const e of schema.edges) {
		const srcPos = placement.get(e.source);
		const tgtPos = placement.get(e.target);
		if (!srcPos || !tgtPos) continue;
		if (srcPos.rowBand !== tgtPos.rowBand || tgtPos.col - srcPos.col <= 1) continue;

		for (let m = srcPos.col + 1; m < tgtPos.col; m++) {
			const midBucket = colBuckets.get(`${srcPos.rowBand}:${m}`);
			if (midBucket && midBucket.length === 1) {
				const midId = midBucket[0];
				if (midId && !nudgedUp.has(midId)) {
					laneCenterY.set(midId, (laneCenterY.get(midId) ?? 0) - 58);
					nudgedUp.add(midId);
				}
			}
		}

		const tgtBucket = colBuckets.get(`${tgtPos.rowBand}:${tgtPos.col}`);
		if (tgtBucket && tgtBucket.length === 1 && !nudgedDown.has(e.target)) {
			laneCenterY.set(e.target, (laneCenterY.get(e.target) ?? 0) + 28);
			nudgedDown.add(e.target);
		}
	}

	for (const n of schema.nodes) {
		const pos = placement.get(n.id);
		if (!pos) continue;
		const center = laneCenterY.get(n.id) ?? ORIGIN_Y + ROW_PITCH / 2;
		const estH = NODE_ESTIMATED_HEIGHT[n.type] ?? 92;
		layout[n.id] = {
			x: ORIGIN_X + pos.col * COL_PITCH,
			y: Math.round(center - estH / 2),
		};
	}
	return layout;
}

export function serializeWorkflowYAML(schema: WorkflowSchema): string {
	return dump(schema, { noRefs: true, lineWidth: 100 });
}

function normalizeNodeConfig(raw: unknown): Record<string, string> | undefined {
	if (raw === undefined || raw === null) return undefined;
	if (typeof raw !== "object" || Array.isArray(raw)) {
		throw new Error("Node config must be an object");
	}
	const out: Record<string, string> = {};
	for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
		if (v === undefined || v === null) continue;
		out[k] = typeof v === "string" ? v : String(v);
	}
	return Object.keys(out).length > 0 ? out : undefined;
}

function normalizeWorkflowLayout(raw: unknown): Record<string, NodeLayout> | undefined {
	if (raw === undefined || raw === null) return undefined;
	if (typeof raw !== "object" || Array.isArray(raw)) {
		throw new Error("Workflow layout must be an object");
	}
	const out: Record<string, NodeLayout> = {};
	for (const [id, point] of Object.entries(raw as Record<string, unknown>)) {
		if (typeof point !== "object" || point === null || Array.isArray(point)) continue;
		const { x, y } = point as { x?: unknown; y?: unknown };
		if (
			typeof x === "number" &&
			Number.isFinite(x) &&
			typeof y === "number" &&
			Number.isFinite(y)
		) {
			out[id] = { x, y };
		}
	}
	return Object.keys(out).length > 0 ? out : undefined;
}

export function parseWorkflowYAML(raw: string): WorkflowSchema {
	const parsed: unknown = load(raw);
	if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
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
	const rawEdges = obj.edges === undefined ? [] : obj.edges;
	if (!Array.isArray(rawEdges)) {
		throw new Error("Workflow edges must be an array");
	}

	const seenNodeIds = new Set<string>();
	const nodes: WorkflowSchema["nodes"] = obj.nodes.map((rawNode, index) => {
		if (typeof rawNode !== "object" || rawNode === null || Array.isArray(rawNode)) {
			throw new Error(`Invalid workflow node entry at index ${index}`);
		}
		const n = rawNode as Record<string, unknown>;
		if (typeof n.id !== "string" || !n.id.trim() || typeof n.type !== "string") {
			throw new Error("Each node requires non-empty string id and type");
		}
		if (seenNodeIds.has(n.id)) {
			throw new Error(`Duplicate workflow node id: ${n.id}`);
		}
		seenNodeIds.add(n.id);
		if (!VALID_NODE_TYPES.has(n.type as NodeType)) {
			throw new Error(`Unsupported node type: ${n.type}`);
		}
		const config = normalizeNodeConfig(n.config);
		return {
			id: n.id,
			type: n.type as NodeType,
			...(typeof n.label === "string" && n.label.trim() ? { label: n.label } : {}),
			...(typeof n.agent_id === "string" && n.agent_id.trim() ? { agent_id: n.agent_id } : {}),
			...(config ? { config } : {}),
		};
	});

	const edges: WorkflowSchema["edges"] = rawEdges.map((rawEdge, index) => {
		if (typeof rawEdge !== "object" || rawEdge === null || Array.isArray(rawEdge)) {
			throw new Error(`Invalid workflow edge entry at index ${index}`);
		}
		const e = rawEdge as Record<string, unknown>;
		if (
			typeof e.source !== "string" ||
			!e.source.trim() ||
			typeof e.target !== "string" ||
			!e.target.trim()
		) {
			throw new Error(`Edge at index ${index} requires non-empty string source and target`);
		}
		return {
			...(typeof e.id === "string" && e.id.trim() ? { id: e.id } : {}),
			source: e.source,
			target: e.target,
			...(typeof e.condition === "string" && e.condition.trim() ? { condition: e.condition } : {}),
		};
	});

	const layout = normalizeWorkflowLayout(obj.layout);
	return {
		schema_version: "1.0",
		name: obj.name,
		...(typeof obj.description === "string" && obj.description.trim()
			? { description: obj.description }
			: {}),
		nodes,
		edges,
		...(layout ? { layout } : {}),
	};
}
