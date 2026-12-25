import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast, tStatus } from "@vflow/ui";
import {
	computeAutoLayout,
	NODE_CATALOG,
	type NodeCatalogEntry,
	parseWorkflowYAML,
	type RFEdge,
	type RFNode,
	type RFNodeData,
	reactFlowToWorkflow,
	serializeWorkflowYAML,
	workflowToReactFlow,
} from "@vflow/workflow-schema";
import { addEdge, type Connection, type Node, useEdgesState, useNodesState } from "@xyflow/react";
import { type DragEvent, useCallback, useMemo, useRef, useState } from "react";
import { DEFAULT_WORKFLOW } from "../components/WorkflowPanels.js";
import { apiClient, useAppStore } from "../store/appStore.js";

export function useWorkflowEditor() {
	const qc = useQueryClient();
	const { locale, selectedProjectId, liveEvents, openApprovalDrawer } = useAppStore();
	const initial = useMemo(() => workflowToReactFlow(DEFAULT_WORKFLOW), []);
	const [nodes, setNodes, onNodesChange] = useNodesState<Node<RFNodeData>>(
		initial.nodes as Node<RFNodeData>[],
	);
	const [edges, setEdges, onEdgesChange] = useEdgesState<RFEdge>(initial.edges);
	const [wfName, setWfName] = useState(DEFAULT_WORKFLOW.name);
	const [selectedNodeId, setSelectedNodeId] = useState<string>("n1");
	const [selectedEdgeId, setSelectedEdgeId] = useState<string>("");
	const [showYAML, setShowYAML] = useState(false);
	const [yamlText, setYamlText] = useState(() => serializeWorkflowYAML(DEFAULT_WORKFLOW));
	const [dirty, setDirty] = useState(false);
	const [feedback, setFeedback] = useState("");
	const [savedId, setSavedId] = useState("");
	const nodeCounterRef = useRef(nodes.length + 1);

	const projectsQ = useQuery({ queryKey: ["projects"], queryFn: () => apiClient.listProjects() });
	const agentsQ = useQuery({ queryKey: ["agents"], queryFn: () => apiClient.listAgents() });
	const activeProjectId = selectedProjectId || projectsQ.data?.[0]?.id || "";
	const workflowsQ = useQuery({
		queryKey: ["workflows", activeProjectId],
		queryFn: () => apiClient.listWorkflows(activeProjectId || undefined),
	});

	const liveNodeStatus = useMemo(() => {
		const map: Record<string, string> = {};
		for (let i = liveEvents.length - 1; i >= 0; i--) {
			const evt = liveEvents[i];
			const nid = evt?.payload?.node_id;
			if (!nid || !evt) continue;
			if (evt.type === "node.started") map[nid] = "running";
			else if (evt.type === "node.completed") map[nid] = "succeeded";
			else if (evt.type === "node.skipped") map[nid] = "cancelled";
			else if (evt.type === "execution.failed") map[nid] = "failed";
		}
		return map;
	}, [liveEvents]);

	const renderedNodes = useMemo(
		() =>
			nodes.map((n) => ({
				...n,
				data: { ...n.data, runStatus: liveNodeStatus[n.id] ?? n.data.runStatus },
			})),
		[nodes, liveNodeStatus],
	);

	const syncYAMLFromGraph = useCallback(
		(nextNodes: Node<RFNodeData>[], nextEdges: RFEdge[], nextName = wfName) => {
			const schema = reactFlowToWorkflow(nextNodes as unknown as RFNode[], nextEdges, {
				name: nextName,
			});
			setYamlText(serializeWorkflowYAML(schema));
			setDirty(true);
		},
		[wfName],
	);

	const onConnect = useCallback(
		(params: Connection) => {
			setEdges((eds) => {
				const next = addEdge(
					{
						id: `e-${params.source}-${params.target}-${Date.now()}`,
						source: params.source,
						target: params.target,
					},
					eds,
				);
				syncYAMLFromGraph(nodes, next);
				return next;
			});
		},
		[nodes, setEdges, syncYAMLFromGraph],
	);

	const addNodeAt = (entry: NodeCatalogEntry, x?: number, y?: number) => {
		const id = `n-${entry.type}-${nodeCounterRef.current++}`;
		const newNode: Node<RFNodeData> = {
			id,
			type: "vflow",
			position: {
				x: x ?? 100 + (nodes.length % 4) * 200,
				y: y ?? 80 + Math.floor(nodes.length / 4) * 120,
			},
			data: { nodeType: entry.type, label: entry.label, config: { ...entry.defaultConfig } },
		};
		const next = [...nodes, newNode];
		setNodes(next);
		setSelectedNodeId(id);
		setSelectedEdgeId("");
		syncYAMLFromGraph(next, edges);
	};

	const duplicateNode = (nodeId: string) => {
		const orig = nodes.find((n) => n.id === nodeId);
		if (!orig) return;
		const id = `n-${orig.data.nodeType}-${nodeCounterRef.current++}`;
		const copy: Node<RFNodeData> = {
			id,
			type: "vflow",
			position: { x: orig.position.x + 48, y: orig.position.y + 48 },
			data: {
				nodeType: orig.data.nodeType,
				label: `${orig.data.label} (copy)`,
				config: { ...orig.data.config },
			},
		};
		const next = [...nodes, copy];
		setNodes(next);
		setSelectedNodeId(id);
		setSelectedEdgeId("");
		syncYAMLFromGraph(next, edges);
	};

	const onDropCanvas = (e: DragEvent<HTMLDivElement>) => {
		e.preventDefault();
		const nodeType = e.dataTransfer.getData("application/vflow-node-type");
		const entry = NODE_CATALOG.find((c) => c.type === nodeType);
		if (!entry) return;
		const bounds = e.currentTarget.getBoundingClientRect();
		addNodeAt(entry, e.clientX - bounds.left - 80, e.clientY - bounds.top - 24);
	};

	const loadSavedWorkflow = (id: string) => {
		const wf = (workflowsQ.data ?? []).find((w) => w.id === id);
		if (!wf) return;
		try {
			const parsed = parseWorkflowYAML(wf.definition_yaml);
			const rf = workflowToReactFlow(parsed);
			setSavedId(wf.id);
			setWfName(wf.name);
			setNodes(rf.nodes as Node<RFNodeData>[]);
			setEdges(rf.edges);
			setYamlText(wf.definition_yaml);
			setDirty(false);
			setFeedback(`Loaded workflow ${wf.name}`);
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Failed to parse workflow YAML");
		}
	};

	const handleAutoLayout = () => {
		const schema = reactFlowToWorkflow(nodes as unknown as RFNode[], edges, { name: wfName });
		const layout = computeAutoLayout(schema);
		const next = nodes.map((n) => ({ ...n, position: layout[n.id] ?? n.position }));
		setNodes(next);
		syncYAMLFromGraph(next, edges);
	};

	const applyYAML = () => {
		try {
			const parsed = parseWorkflowYAML(yamlText);
			const rf = workflowToReactFlow(parsed);
			setWfName(parsed.name);
			setNodes(rf.nodes as Node<RFNodeData>[]);
			setEdges(rf.edges);
			setDirty(true);
			setFeedback("YAML synced to canvas.");
		} catch (err) {
			const msg = err instanceof Error ? err.message : "Invalid YAML";
			setFeedback(msg);
			toast.error(msg);
		}
	};

	const saveMutation = useMutation({
		mutationFn: async () => {
			const schema = reactFlowToWorkflow(nodes as unknown as RFNode[], edges, { name: wfName });
			const yaml = serializeWorkflowYAML(schema);
			setYamlText(yaml);
			if (savedId) {
				return apiClient.updateWorkflow(savedId, { name: wfName, definition_yaml: yaml });
			}
			return apiClient.createWorkflow({
				project_id: activeProjectId,
				name: wfName,
				definition_yaml: yaml,
			});
		},
		onSuccess: (wf) => {
			setSavedId(wf.id);
			setDirty(false);
			setFeedback(`Saved workflow ${wf.id}`);
			toast.success(`Saved workflow ${wf.name}`);
			void qc.invalidateQueries({ queryKey: ["workflows"] });
		},
		onError: (err) => {
			const msg = err instanceof Error ? err.message : "Save failed";
			setFeedback(msg);
			toast.error(msg);
		},
	});

	const ensureSavedId = async () =>
		!savedId || dirty ? (await saveMutation.mutateAsync()).id : savedId;

	const validateMutation = useMutation({
		mutationFn: async () => apiClient.validateWorkflow(await ensureSavedId()),
		onSuccess: (res) => {
			const msg = res.valid ? `Valid (${res.order?.length ?? 0} nodes)` : `Invalid: ${res.error}`;
			setFeedback(msg);
			if (res.valid) toast.success(msg);
			else toast.error(msg);
		},
		onError: (err) => toast.error(err instanceof Error ? err.message : "Validation failed"),
	});

	const runMutation = useMutation({
		mutationFn: async () => apiClient.runWorkflow(await ensureSavedId()),
		onSuccess: (ex) => {
			const msg = `Execution ${ex.id.slice(0, 8)}: ${tStatus(locale, ex.status)}`;
			setFeedback(msg);
			toast.success(msg);
			void qc.invalidateQueries({ queryKey: ["executions"] });
			void qc.invalidateQueries({ queryKey: ["approvals"] });
			if (ex.status === "paused") openApprovalDrawer(null);
		},
		onError: (err) => {
			const msg = err instanceof Error ? err.message : "Run failed";
			setFeedback(msg);
			toast.error(msg);
		},
	});

	const resetNewWorkflow = () => {
		const fresh = workflowToReactFlow(DEFAULT_WORKFLOW);
		setSavedId("");
		setWfName(DEFAULT_WORKFLOW.name);
		setNodes(fresh.nodes as Node<RFNodeData>[]);
		setEdges(fresh.edges);
		setYamlText(serializeWorkflowYAML(DEFAULT_WORKFLOW));
		setSelectedNodeId("n1");
		setSelectedEdgeId("");
		setDirty(false);
		setFeedback("");
	};

	return {
		nodes,
		renderedNodes,
		edges,
		setNodes,
		setEdges,
		onNodesChange,
		onEdgesChange,
		wfName,
		setWfName,
		selectedNodeId,
		setSelectedNodeId,
		selectedEdgeId,
		setSelectedEdgeId,
		showYAML,
		setShowYAML,
		yamlText,
		setYamlText,
		dirty,
		setDirty,
		feedback,
		savedId,
		activeProjectId,
		agents: agentsQ.data ?? [],
		workflows: workflowsQ.data ?? [],
		syncYAMLFromGraph,
		onConnect,
		addNodeAt,
		duplicateNode,
		onDropCanvas,
		loadSavedWorkflow,
		handleAutoLayout,
		applyYAML,
		saveMutation,
		validateMutation,
		runMutation,
		resetNewWorkflow,
	};
}
