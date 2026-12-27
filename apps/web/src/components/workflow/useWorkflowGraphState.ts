import {
	computeAutoLayout,
	NODE_CATALOG,
	type NodeType,
	type RFEdge,
	type RFNode,
	type RFNodeData,
	reactFlowToWorkflow,
	type WorkflowSchema,
	workflowToReactFlow,
} from "@vflow/workflow-schema";
import { addEdge, type Connection, type Node, useEdgesState, useNodesState } from "@xyflow/react";
import { useCallback, useMemo, useRef, useState } from "react";

export function nextUniqueNodeId(
	nodeType: NodeType,
	existingNodes: ReadonlyArray<Node<RFNodeData>>,
): string {
	const existing = new Set(existingNodes.map((n) => n.id));
	let idx = existingNodes.length + 1;
	while (existing.has(`${nodeType}-${idx}`)) {
		idx++;
	}
	return `${nodeType}-${idx}`;
}

export interface UseWorkflowGraphStateOptions {
	initialSchema: WorkflowSchema;
	initialSelectedNodeId?: string;
	onGraphMutated?: (nodes: Node<RFNodeData>[], edges: RFEdge[]) => void;
}

/**
 * Shared React Flow graph state hook used by both `useWorkflowEditor`
 * and Design Studio live preview.
 */
export function useWorkflowGraphState({
	initialSchema,
	initialSelectedNodeId = "",
	onGraphMutated,
}: UseWorkflowGraphStateOptions) {
	const initialGraph = useMemo(() => workflowToReactFlow(initialSchema), [initialSchema]);
	const [nodes, setNodes, onNodesChange] = useNodesState<Node<RFNodeData>>(
		initialGraph.nodes as Node<RFNodeData>[],
	);
	const [edges, setEdges, onEdgesChange] = useEdgesState<RFEdge>(initialGraph.edges);
	const [selectedNodeId, setSelectedNodeId] = useState<string>(initialSelectedNodeId);
	const [selectedEdgeId, setSelectedEdgeId] = useState<string>("");

	const nodesRef = useRef(nodes);
	nodesRef.current = nodes;
	const edgesRef = useRef(edges);
	edgesRef.current = edges;

	const onGraphMutatedRef = useRef(onGraphMutated);
	onGraphMutatedRef.current = onGraphMutated;

	const emitMutated = useCallback((nextNodes: Node<RFNodeData>[], nextEdges: RFEdge[]) => {
		nodesRef.current = nextNodes;
		edgesRef.current = nextEdges;
		onGraphMutatedRef.current?.(nextNodes, nextEdges);
	}, []);

	const selectedNode = useMemo(
		() => nodes.find((n) => n.id === selectedNodeId),
		[nodes, selectedNodeId],
	);
	const selectedEdge = useMemo(
		() => edges.find((e) => e.id === selectedEdgeId),
		[edges, selectedEdgeId],
	);

	const loadSchema = useCallback(
		(schema: WorkflowSchema, nodeStatusById?: Record<string, string>, nextSelectedNodeId = "") => {
			const converted = workflowToReactFlow(schema);
			const nextNodes = (converted.nodes as Node<RFNodeData>[]).map((n) =>
				nodeStatusById?.[n.id] ? { ...n, data: { ...n.data, runStatus: nodeStatusById[n.id] } } : n,
			);
			setNodes(nextNodes);
			setEdges(converted.edges);
			nodesRef.current = nextNodes;
			edgesRef.current = converted.edges;
			setSelectedNodeId(nextSelectedNodeId);
			setSelectedEdgeId("");
		},
		[setEdges, setNodes],
	);

	const addNode = useCallback(
		(nodeType: NodeType, position?: { x: number; y: number }) => {
			const entry = NODE_CATALOG.find((c) => c.type === nodeType);
			const curNodes = nodesRef.current;
			const id = nextUniqueNodeId(nodeType, curNodes);
			const nextPos = position ?? {
				x: 100 + (curNodes.length % 4) * 240,
				y: 80 + Math.floor(curNodes.length / 4) * 140,
			};
			const newNode: Node<RFNodeData> = {
				id,
				type: "vflow",
				position: nextPos,
				data: {
					label: entry?.label ?? nodeType,
					nodeType,
					config: { ...(entry?.defaultConfig ?? {}) },
				},
			};
			const nextNodes = [...curNodes, newNode];
			setNodes(nextNodes);
			setSelectedNodeId(id);
			setSelectedEdgeId("");
			emitMutated(nextNodes, edgesRef.current);
		},
		[emitMutated, setNodes],
	);

	const duplicateNode = useCallback(
		(nodeId: string) => {
			const curNodes = nodesRef.current;
			const source = curNodes.find((n) => n.id === nodeId);
			if (!source) return;
			const id = nextUniqueNodeId(source.data.nodeType, curNodes);
			const copy: Node<RFNodeData> = {
				...source,
				id,
				selected: false,
				position: { x: source.position.x + 36, y: source.position.y + 36 },
				data: {
					...source.data,
					label: `${source.data.label} (copy)`,
					config: { ...source.data.config },
				},
			};
			const nextNodes = [...curNodes, copy];
			setNodes(nextNodes);
			setSelectedNodeId(id);
			setSelectedEdgeId("");
			emitMutated(nextNodes, edgesRef.current);
		},
		[emitMutated, setNodes],
	);

	const onConnect = useCallback(
		(connection: Connection) => {
			if (!connection.source || !connection.target || connection.source === connection.target) {
				return;
			}
			const nextEdges = addEdge(
				{
					id: `e-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
					source: connection.source,
					target: connection.target,
				},
				edgesRef.current,
			);
			setEdges(nextEdges);
			emitMutated(nodesRef.current, nextEdges);
		},
		[emitMutated, setEdges],
	);

	const onDelete = useCallback(
		({
			nodes: deletedNodes,
			edges: deletedEdges,
		}: {
			nodes: Node<RFNodeData>[];
			edges: RFEdge[];
		}) => {
			const deletedNodeIds = new Set(deletedNodes.map((n) => n.id));
			const deletedEdgeIds = new Set(deletedEdges.map((e) => e.id));
			const nextNodes = nodesRef.current.filter((n) => !deletedNodeIds.has(n.id));
			const nextEdges = edgesRef.current.filter(
				(e) =>
					!deletedEdgeIds.has(e.id) &&
					!deletedNodeIds.has(e.source) &&
					!deletedNodeIds.has(e.target),
			);
			if (selectedNodeId && deletedNodeIds.has(selectedNodeId)) {
				setSelectedNodeId("");
			}
			if (selectedEdgeId && !nextEdges.some((e) => e.id === selectedEdgeId)) {
				setSelectedEdgeId("");
			}
			emitMutated(nextNodes, nextEdges);
		},
		[emitMutated, selectedEdgeId, selectedNodeId],
	);

	const onNodeDragStop = useCallback(
		(_: unknown, node: Node<RFNodeData>, draggedNodes?: Node<RFNodeData>[]) => {
			const moved = new Map(
				(draggedNodes?.length ? draggedNodes : [node]).map((d) => [d.id, d.position]),
			);
			const nextNodes = nodesRef.current.map((n) => ({
				...n,
				position: moved.get(n.id) ?? n.position,
			}));
			setNodes(nextNodes);
			emitMutated(nextNodes, edgesRef.current);
		},
		[emitMutated, setNodes],
	);

	const deleteNode = useCallback(
		(nodeId: string) => {
			const nextNodes = nodesRef.current.filter((n) => n.id !== nodeId);
			const nextEdges = edgesRef.current.filter((e) => e.source !== nodeId && e.target !== nodeId);
			setNodes(nextNodes);
			setEdges(nextEdges);
			if (selectedNodeId === nodeId) setSelectedNodeId("");
			if (selectedEdgeId && !nextEdges.some((e) => e.id === selectedEdgeId)) {
				setSelectedEdgeId("");
			}
			emitMutated(nextNodes, nextEdges);
		},
		[emitMutated, selectedEdgeId, selectedNodeId, setEdges, setNodes],
	);

	const deleteEdge = useCallback(
		(edgeId: string) => {
			const nextEdges = edgesRef.current.filter((e) => e.id !== edgeId);
			setEdges(nextEdges);
			if (selectedEdgeId === edgeId) setSelectedEdgeId("");
			emitMutated(nodesRef.current, nextEdges);
		},
		[emitMutated, selectedEdgeId, setEdges],
	);

	const updateNodeLabel = useCallback(
		(nodeId: string, label: string) => {
			const nextNodes = nodesRef.current.map((n) =>
				n.id === nodeId ? { ...n, data: { ...n.data, label } } : n,
			);
			setNodes(nextNodes);
			emitMutated(nextNodes, edgesRef.current);
		},
		[emitMutated, setNodes],
	);

	const updateNodeConfig = useCallback(
		(nodeId: string, key: string, value: string) => {
			const nextNodes = nodesRef.current.map((n) =>
				n.id === nodeId
					? { ...n, data: { ...n.data, config: { ...n.data.config, [key]: value } } }
					: n,
			);
			setNodes(nextNodes);
			emitMutated(nextNodes, edgesRef.current);
		},
		[emitMutated, setNodes],
	);

	const updateEdgeCondition = useCallback(
		(edgeId: string, condition: string | undefined) => {
			const nextEdges = edgesRef.current.map((e) =>
				e.id === edgeId ? { ...e, label: condition || undefined } : e,
			);
			setEdges(nextEdges);
			emitMutated(nodesRef.current, nextEdges);
		},
		[emitMutated, setEdges],
	);

	const applyAutoLayout = useCallback(
		(meta: { name: string; description?: string }) => {
			const schema = reactFlowToWorkflow(
				nodesRef.current as unknown as RFNode[],
				edgesRef.current,
				meta,
			);
			const nextLayout = computeAutoLayout(schema);
			const nextNodes = nodesRef.current.map((n) => ({
				...n,
				position: nextLayout[n.id] ?? n.position,
			}));
			setNodes(nextNodes);
			emitMutated(nextNodes, edgesRef.current);
		},
		[emitMutated, setNodes],
	);

	return {
		nodes,
		edges,
		setNodes,
		setEdges,
		onNodesChange,
		onEdgesChange,
		selectedNodeId,
		selectedEdgeId,
		setSelectedNodeId,
		setSelectedEdgeId,
		selectedNode,
		selectedEdge,
		loadSchema,
		addNode,
		duplicateNode,
		onConnect,
		onDelete,
		onNodeDragStop,
		deleteNode,
		deleteEdge,
		updateNodeLabel,
		updateNodeConfig,
		updateEdgeCondition,
		applyAutoLayout,
	};
}
