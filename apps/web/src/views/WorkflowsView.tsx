import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
	ActionButton,
	Panel,
	StatusBadge,
	TextArea,
	TextInput,
	t,
	toast,
	tStatus,
} from "@vflow/ui";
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
	type WorkflowSchema,
	workflowToReactFlow,
} from "@vflow/workflow-schema";
import {
	addEdge,
	Background,
	type Connection,
	Controls,
	MiniMap,
	type Node,
	ReactFlow,
	useEdgesState,
	useNodesState,
} from "@xyflow/react";
import { type DragEvent, useCallback, useMemo, useRef, useState } from "react";
import { VFlowNodeCard, WorkflowInspector } from "../components/WorkflowPanels.js";
import { apiClient, useAppStore } from "../store/appStore.js";

const DEFAULT_WORKFLOW: WorkflowSchema = {
	schema_version: "1.0",
	name: "MVP 10-Node Workflow",
	nodes: NODE_CATALOG.map((entry, i) => ({
		id: `n${i + 1}`,
		type: entry.type,
		label: entry.label,
		config: { ...entry.defaultConfig },
	})),
	edges: NODE_CATALOG.slice(0, -1).map((_, i) => ({
		id: `e${i + 1}`,
		source: `n${i + 1}`,
		target: `n${i + 2}`,
	})),
};

export function WorkflowsView() {
	const qc = useQueryClient();
	const { locale, theme, selectedProjectId, liveEvents, openApprovalDrawer } = useAppStore();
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
	const activeProjectId = selectedProjectId || projectsQ.data?.[0]?.id || "";
	const workflowsQ = useQuery({
		queryKey: ["workflows", activeProjectId],
		queryFn: () => apiClient.listWorkflows(activeProjectId || undefined),
	});

	const nodeTypes = useMemo(() => ({ vflow: VFlowNodeCard }), []);

	// Overlay live execution status per node from WebSocket stream.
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

	const onDragStartPalette = (e: DragEvent, entry: NodeCatalogEntry) => {
		e.dataTransfer.setData("application/vflow-node-type", entry.type);
		e.dataTransfer.effectAllowed = "move";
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
		mutationFn: () => {
			const schema = reactFlowToWorkflow(nodes as unknown as RFNode[], edges, { name: wfName });
			const yaml = serializeWorkflowYAML(schema);
			setYamlText(yaml);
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

	const validateMutation = useMutation({
		mutationFn: () => apiClient.validateWorkflow(savedId),
		onSuccess: (res) => {
			const msg = res.valid ? `Valid (${res.order?.length ?? 0} nodes)` : `Invalid: ${res.error}`;
			setFeedback(msg);
			if (res.valid) toast.success(msg);
			else toast.error(msg);
		},
		onError: (err) => toast.error(err instanceof Error ? err.message : "Validation failed"),
	});

	const runMutation = useMutation({
		mutationFn: () => apiClient.runWorkflow(savedId),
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

	const selectedNode = nodes.find((n) => n.id === selectedNodeId);
	const selectedEdge = edges.find((e) => e.id === selectedEdgeId);

	return (
		<div className="flex flex-col gap-3">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<div className="flex flex-wrap items-center gap-2">
					<h1 className="text-lg font-semibold tracking-tight">{t(locale, "nav_workflows")}</h1>
					<TextInput
						aria-label="Workflow name"
						value={wfName}
						onChange={(e) => {
							setWfName(e.target.value);
							syncYAMLFromGraph(nodes, edges, e.target.value);
						}}
						className="w-48"
					/>
					<select
						aria-label={t(locale, "saved_workflows")}
						value={savedId}
						onChange={(e) => loadSavedWorkflow(e.target.value)}
						className="vf-mono rounded-md px-2 py-1.5 text-xs"
						style={{
							background: "var(--vf-surface)",
							border: "1px solid var(--vf-border)",
							color: "var(--vf-text)",
						}}
					>
						<option value="">{t(locale, "saved_workflows")}...</option>
						{(workflowsQ.data ?? []).map((wf) => (
							<option key={wf.id} value={wf.id}>
								{wf.name}
							</option>
						))}
					</select>
					{dirty && <StatusBadge status="partial" label={t(locale, "unsaved_changes")} />}
				</div>
				<div className="flex flex-wrap gap-1.5">
					<ActionButton onClick={handleAutoLayout}>{t(locale, "auto_layout")}</ActionButton>
					<ActionButton onClick={() => setShowYAML((v) => !v)}>YAML</ActionButton>
					<ActionButton
						loading={saveMutation.isPending}
						disabled={!activeProjectId}
						onClick={() => saveMutation.mutate()}
					>
						{t(locale, "save")}
					</ActionButton>
					<ActionButton
						loading={validateMutation.isPending}
						disabled={!savedId}
						onClick={() => validateMutation.mutate()}
					>
						{t(locale, "validate")}
					</ActionButton>
					<ActionButton
						variant="primary"
						loading={runMutation.isPending}
						disabled={!savedId}
						onClick={() => runMutation.mutate()}
					>
						{t(locale, "run")}
					</ActionButton>
				</div>
			</div>

			{feedback && (
				<div
					role="status"
					aria-live="polite"
					className="vf-mono rounded px-3 py-1.5 text-xs"
					style={{ background: "var(--vf-surface-elevated)", border: "1px solid var(--vf-border)" }}
				>
					{feedback}
				</div>
			)}

			<div className="grid grid-cols-1 gap-3 md:grid-cols-[176px_1fr_230px]">
				<Panel title={t(locale, "palette_10_nodes")}>
					<div className="grid grid-cols-2 gap-1.5 md:grid-cols-1">
						{NODE_CATALOG.map((entry) => (
							<button
								key={entry.type}
								type="button"
								draggable
								onDragStart={(e) => onDragStartPalette(e, entry)}
								onClick={() => addNodeAt(entry)}
								className="cursor-grab rounded px-2 py-1.5 text-left text-xs active:cursor-grabbing"
								style={{
									background: "var(--vf-surface-elevated)",
									border: `1px solid ${entry.colorVar}`,
								}}
							>
								<div className="truncate font-medium">{entry.label}</div>
								<div
									className="vf-mono truncate text-[10px]"
									style={{ color: "var(--vf-text-muted)" }}
								>
									{entry.type}
								</div>
							</button>
						))}
					</div>
				</Panel>

				<div
					role="application"
					aria-label="Workflow canvas"
					className="h-[520px] min-h-[420px] overflow-hidden rounded-md md:h-[calc(100vh-200px)]"
					style={{ border: "1px solid var(--vf-border)", background: "var(--vf-bg)" }}
					onDragOver={(e) => {
						e.preventDefault();
						e.dataTransfer.dropEffect = "move";
					}}
					onDrop={onDropCanvas}
				>
					<ReactFlow
						className={theme}
						nodes={renderedNodes}
						edges={edges}
						nodeTypes={nodeTypes}
						onNodesChange={(changes) => {
							onNodesChange(changes);
							setDirty(true);
						}}
						onEdgesChange={(changes) => {
							onEdgesChange(changes);
							setDirty(true);
						}}
						onConnect={onConnect}
						onNodeClick={(_, n) => {
							setSelectedNodeId(n.id);
							setSelectedEdgeId("");
						}}
						onEdgeClick={(_, edge) => {
							setSelectedEdgeId(edge.id);
							setSelectedNodeId("");
						}}
						fitView
					>
						<MiniMap />
						<Controls />
						<Background />
					</ReactFlow>
				</div>

				<WorkflowInspector
					locale={locale}
					selectedNode={selectedNode}
					selectedEdge={selectedEdge}
					onUpdateEdgeCondition={(edgeId, condition) => {
						const next = edges.map((ed) => (ed.id === edgeId ? { ...ed, label: condition } : ed));
						setEdges(next);
						syncYAMLFromGraph(nodes, next);
					}}
					onUpdateNodeLabel={(nodeId, label) => {
						const next = nodes.map((n) =>
							n.id === nodeId ? { ...n, data: { ...n.data, label } } : n,
						);
						setNodes(next);
						syncYAMLFromGraph(next, edges);
					}}
					onUpdateNodeConfig={(nodeId, key, value) => {
						const next = nodes.map((n) =>
							n.id === nodeId
								? { ...n, data: { ...n.data, config: { ...n.data.config, [key]: value } } }
								: n,
						);
						setNodes(next);
						syncYAMLFromGraph(next, edges);
					}}
				/>
			</div>

			{showYAML && (
				<Panel
					title="Workflow YAML (UI-Agnostic Core Schema)"
					actions={<ActionButton onClick={applyYAML}>{t(locale, "apply_yaml")}</ActionButton>}
				>
					<TextArea
						aria-label="Workflow YAML editor"
						value={yamlText}
						onChange={(e) => setYamlText(e.target.value)}
						rows={12}
						className="vf-mono w-full"
					/>
				</Panel>
			)}
		</div>
	);
}
