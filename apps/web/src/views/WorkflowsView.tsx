import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
	ActionButton,
	PageHeader,
	SelectInput,
	StatusBadge,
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
import { BadgeCheck, Code2, FilePlus2, GitBranch, LayoutGrid, Play, Save } from "lucide-react";
import { type DragEvent, useCallback, useMemo, useRef, useState } from "react";
import {
	DEFAULT_WORKFLOW,
	VFlowNodeCard,
	WorkflowInspector,
	WorkflowNodePalette,
	WorkflowYamlPanel,
} from "../components/WorkflowPanels.js";
import { apiClient, useAppStore } from "../store/appStore.js";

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
	const agentsQ = useQuery({ queryKey: ["agents"], queryFn: () => apiClient.listAgents() });
	const activeProjectId = selectedProjectId || projectsQ.data?.[0]?.id || "";
	const workflowsQ = useQuery({
		queryKey: ["workflows", activeProjectId],
		queryFn: () => apiClient.listWorkflows(activeProjectId || undefined),
	});

	const nodeTypes = useMemo(() => ({ vflow: VFlowNodeCard }), []);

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
		mutationFn: async () => {
			const schema = reactFlowToWorkflow(nodes as unknown as RFNode[], edges, { name: wfName });
			const yaml = serializeWorkflowYAML(schema);
			setYamlText(yaml);
			if (savedId) {
				return apiClient.updateWorkflow(savedId, {
					name: wfName,
					definition_yaml: yaml,
				});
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

	const selectedNode = nodes.find((n) => n.id === selectedNodeId);
	const selectedEdge = edges.find((e) => e.id === selectedEdgeId);

	return (
		<div className="flex flex-col gap-3">
			<PageHeader
				icon={<GitBranch size={18} />}
				tone="verifying"
				title={t(locale, "nav_workflows")}
				subtitle={t(locale, "workflows_subtitle")}
				badge={
					dirty ? <StatusBadge status="partial" label={t(locale, "unsaved_changes")} /> : undefined
				}
				actions={
					<>
						<ActionButton
							size="sm"
							icon={<FilePlus2 size={13} aria-hidden="true" />}
							onClick={resetNewWorkflow}
						>
							{t(locale, "new_workflow")}
						</ActionButton>
						<ActionButton
							size="sm"
							icon={<LayoutGrid size={13} aria-hidden="true" />}
							onClick={handleAutoLayout}
						>
							{t(locale, "auto_layout")}
						</ActionButton>
						<ActionButton
							size="sm"
							variant={showYAML ? "primary" : "default"}
							icon={<Code2 size={13} aria-hidden="true" />}
							onClick={() => setShowYAML((v) => !v)}
						>
							YAML
						</ActionButton>
						<ActionButton
							size="sm"
							icon={<Save size={13} aria-hidden="true" />}
							loading={saveMutation.isPending}
							disabled={!activeProjectId}
							onClick={() => saveMutation.mutate()}
						>
							{t(locale, "save")}
						</ActionButton>
						<ActionButton
							size="sm"
							icon={<BadgeCheck size={13} aria-hidden="true" />}
							loading={validateMutation.isPending}
							disabled={!activeProjectId}
							onClick={() => validateMutation.mutate()}
						>
							{t(locale, "validate")}
						</ActionButton>
						<ActionButton
							size="sm"
							variant="primary"
							icon={<Play size={13} aria-hidden="true" />}
							loading={runMutation.isPending}
							disabled={!activeProjectId}
							onClick={() => runMutation.mutate()}
						>
							{t(locale, "run")}
						</ActionButton>
					</>
				}
			/>

			<div className="flex flex-wrap items-center gap-2">
				<TextInput
					aria-label="Workflow name"
					value={wfName}
					onChange={(e) => {
						setWfName(e.target.value);
						syncYAMLFromGraph(nodes, edges, e.target.value);
					}}
					className="w-52 font-medium"
				/>
				<SelectInput
					aria-label={t(locale, "saved_workflows")}
					value={savedId}
					onChange={(e) => loadSavedWorkflow(e.target.value)}
					className="vf-mono"
				>
					<option value="">{t(locale, "saved_workflows")}...</option>
					{(workflowsQ.data ?? []).map((wf) => (
						<option key={wf.id} value={wf.id}>
							{wf.name}
						</option>
					))}
				</SelectInput>
				{feedback && (
					<div
						role="status"
						aria-live="polite"
						className="vf-mono rounded-md px-2.5 py-1 text-xs"
						style={{
							background: "var(--vf-accent-bg)",
							border: "1px solid var(--vf-accent-border)",
							color: "var(--vf-accent-fg)",
						}}
					>
						{feedback}
					</div>
				)}
			</div>

			<div className="grid grid-cols-1 gap-3 md:grid-cols-[196px_1fr_240px]">
				<WorkflowNodePalette
					locale={locale}
					onDragStart={onDragStartPalette}
					onAddNode={(entry) => addNodeAt(entry)}
				/>

				<div
					role="application"
					aria-label="Workflow canvas"
					className="h-[520px] min-h-[420px] overflow-hidden rounded-lg md:h-[calc(100vh-225px)]"
					style={{
						border: "1px solid var(--vf-border)",
						background: "var(--vf-surface-sunken)",
						boxShadow: "var(--vf-shadow-sm)",
					}}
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
						onNodesChange={onNodesChange}
						onEdgesChange={onEdgesChange}
						onNodeDragStop={(_, node) => {
							const next = nodes.map((n) =>
								n.id === node.id ? { ...n, position: node.position } : n,
							);
							syncYAMLFromGraph(next, edges);
						}}
						onNodesDelete={() => setDirty(true)}
						onEdgesDelete={() => setDirty(true)}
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
						<Background color="var(--vf-border-strong)" gap={20} size={1.2} />
					</ReactFlow>
				</div>

				<WorkflowInspector
					locale={locale}
					agents={agentsQ.data ?? []}
					selectedNode={selectedNode}
					selectedEdge={selectedEdge}
					onUpdateEdgeCondition={(edgeId, condition) => {
						const next = edges.map((ed) => (ed.id === edgeId ? { ...ed, label: condition } : ed));
						setEdges(next);
						syncYAMLFromGraph(nodes, next);
					}}
					onDeleteEdge={(edgeId) => {
						const next = edges.filter((ed) => ed.id !== edgeId);
						setEdges(next);
						setSelectedEdgeId("");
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
					onDeleteNode={(nodeId) => {
						const nextNodes = nodes.filter((n) => n.id !== nodeId);
						const nextEdges = edges.filter((e) => e.source !== nodeId && e.target !== nodeId);
						setNodes(nextNodes);
						setEdges(nextEdges);
						setSelectedNodeId("");
						syncYAMLFromGraph(nextNodes, nextEdges);
					}}
				/>
			</div>

			{showYAML && (
				<WorkflowYamlPanel
					locale={locale}
					yamlText={yamlText}
					onYamlChange={setYamlText}
					onApply={applyYAML}
				/>
			)}
		</div>
	);
}
