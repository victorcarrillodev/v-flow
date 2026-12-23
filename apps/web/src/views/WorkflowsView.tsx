import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ActionButton, Panel, StatusBadge, t } from "@vflow/ui";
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
	Handle,
	MiniMap,
	type Node,
	type NodeProps,
	Position,
	ReactFlow,
	useEdgesState,
	useNodesState,
} from "@xyflow/react";
import { useCallback, useMemo, useState } from "react";
import { apiClient, useAppStore } from "../store/appStore.js";

function VFlowNodeCard({ data, selected }: NodeProps<Node<RFNodeData>>) {
	const meta = NODE_CATALOG.find((c) => c.type === data.nodeType);
	const accent = meta?.colorVar ?? "var(--vf-accent)";
	return (
		<div
			className="min-w-44 rounded-md px-3 py-2 shadow"
			style={{
				background: "var(--vf-surface-elevated)",
				border: `1.5px solid ${selected ? "var(--vf-accent)" : accent}`,
				color: "var(--vf-text)",
			}}
		>
			<Handle type="target" position={Position.Left} />
			<div className="vf-mono text-[10px] font-semibold" style={{ color: accent }}>
				{data.nodeType}
			</div>
			<div className="mt-0.5 text-xs font-medium">{data.label}</div>
			{data.runStatus && (
				<div className="mt-1">
					<StatusBadge status={data.runStatus} />
				</div>
			)}
			<Handle type="source" position={Position.Right} />
		</div>
	);
}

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
	const { locale, selectedProjectId } = useAppStore();
	const initial = useMemo(() => workflowToReactFlow(DEFAULT_WORKFLOW), []);
	const [nodes, setNodes, onNodesChange] = useNodesState<Node<RFNodeData>>(
		initial.nodes as Node<RFNodeData>[],
	);
	const [edges, setEdges, onEdgesChange] = useEdgesState<RFEdge>(initial.edges);
	const [wfName, setWfName] = useState(DEFAULT_WORKFLOW.name);
	const [selectedNodeId, setSelectedNodeId] = useState<string>("n1");
	const [showYAML, setShowYAML] = useState(false);
	const [yamlText, setYamlText] = useState(() => serializeWorkflowYAML(DEFAULT_WORKFLOW));
	const [feedback, setFeedback] = useState("");
	const [savedId, setSavedId] = useState("");

	const { data: projects = [] } = useQuery({
		queryKey: ["projects"],
		queryFn: () => apiClient.listProjects(),
	});
	const activeProjectId = selectedProjectId || projects[0]?.id || "";
	const nodeTypes = useMemo(() => ({ vflow: VFlowNodeCard }), []);

	const syncYAMLFromGraph = useCallback(
		(nextNodes: Node<RFNodeData>[], nextEdges: RFEdge[]) => {
			const schema = reactFlowToWorkflow(nextNodes as unknown as RFNode[], nextEdges, {
				name: wfName,
			});
			setYamlText(serializeWorkflowYAML(schema));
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

	const addPaletteNode = (entry: NodeCatalogEntry) => {
		const id = `n-${entry.type}-${nodes.length + 1}`;
		const newNode: Node<RFNodeData> = {
			id,
			type: "vflow",
			position: { x: 100 + (nodes.length % 4) * 200, y: 80 + Math.floor(nodes.length / 4) * 120 },
			data: { nodeType: entry.type, label: entry.label, config: { ...entry.defaultConfig } },
		};
		const next = [...nodes, newNode];
		setNodes(next);
		setSelectedNodeId(id);
		syncYAMLFromGraph(next, edges);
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
			setFeedback("YAML synced to canvas.");
		} catch (err) {
			setFeedback(err instanceof Error ? err.message : "Invalid YAML");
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
			setFeedback(`Saved workflow ${wf.id}`);
			void qc.invalidateQueries({ queryKey: ["workflows"] });
		},
		onError: (err) => setFeedback(err instanceof Error ? err.message : "Save failed"),
	});

	const validateMutation = useMutation({
		mutationFn: () => apiClient.validateWorkflow(savedId),
		onSuccess: (res) =>
			setFeedback(res.valid ? `Valid (${res.order?.length ?? 0} nodes)` : `Invalid: ${res.error}`),
	});

	const runMutation = useMutation({
		mutationFn: () => apiClient.runWorkflow(savedId),
		onSuccess: (ex) => setFeedback(`Execution ${ex.id}: ${ex.status}`),
	});

	const selectedNode = nodes.find((n) => n.id === selectedNodeId);

	return (
		<div className="flex flex-col gap-3">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<div className="flex items-center gap-2">
					<h1 className="text-lg font-semibold">{t(locale, "nav_workflows")}</h1>
					<input
						value={wfName}
						onChange={(e) => setWfName(e.target.value)}
						className="rounded px-2.5 py-1 text-xs outline-none"
						style={{ background: "var(--vf-surface)", border: "1px solid var(--vf-border)" }}
					/>
				</div>
				<div className="flex flex-wrap gap-1.5">
					<ActionButton onClick={handleAutoLayout}>{t(locale, "auto_layout")}</ActionButton>
					<ActionButton onClick={() => setShowYAML((v) => !v)}>YAML</ActionButton>
					<ActionButton onClick={() => saveMutation.mutate()} disabled={!activeProjectId}>
						{t(locale, "save")}
					</ActionButton>
					<ActionButton onClick={() => validateMutation.mutate()} disabled={!savedId}>
						{t(locale, "validate")}
					</ActionButton>
					<ActionButton variant="primary" onClick={() => runMutation.mutate()} disabled={!savedId}>
						{t(locale, "run")}
					</ActionButton>
				</div>
			</div>

			{feedback && (
				<div
					className="vf-mono rounded px-3 py-1.5 text-xs"
					style={{ background: "var(--vf-surface-elevated)", border: "1px solid var(--vf-border)" }}
				>
					{feedback}
				</div>
			)}

			<div className="grid grid-cols-1 gap-3 lg:grid-cols-[200px_1fr_240px]">
				<Panel title="10-Node Palette">
					<div className="flex flex-col gap-1.5">
						{NODE_CATALOG.map((entry) => (
							<button
								key={entry.type}
								type="button"
								onClick={() => addPaletteNode(entry)}
								className="cursor-pointer rounded px-2.5 py-1.5 text-left text-xs"
								style={{
									background: "var(--vf-surface-elevated)",
									border: `1px solid ${entry.colorVar}`,
								}}
							>
								<div className="font-medium">{entry.label}</div>
								<div className="vf-mono text-[10px]" style={{ color: "var(--vf-text-muted)" }}>
									{entry.type}
								</div>
							</button>
						))}
					</div>
				</Panel>

				<div
					className="h-[520px] rounded-md"
					style={{ border: "1px solid var(--vf-border)", background: "var(--vf-bg)" }}
				>
					<ReactFlow
						nodes={nodes}
						edges={edges}
						nodeTypes={nodeTypes}
						onNodesChange={onNodesChange}
						onEdgesChange={onEdgesChange}
						onConnect={onConnect}
						onNodeClick={(_, n) => setSelectedNodeId(n.id)}
						fitView
					>
						<MiniMap />
						<Controls />
						<Background />
					</ReactFlow>
				</div>

				<Panel title="Inspector">
					{!selectedNode ? (
						<p className="text-xs" style={{ color: "var(--vf-text-muted)" }}>
							Select a node to inspect properties.
						</p>
					) : (
						<div className="flex flex-col gap-2 text-xs">
							<div className="vf-mono" style={{ color: "var(--vf-text-muted)" }}>
								{selectedNode.id} ({selectedNode.data.nodeType})
							</div>
							<label className="flex flex-col gap-1">
								<span>Label</span>
								<input
									value={selectedNode.data.label}
									onChange={(e) => {
										const next = nodes.map((n) =>
											n.id === selectedNode.id
												? { ...n, data: { ...n.data, label: e.target.value } }
												: n,
										);
										setNodes(next);
										syncYAMLFromGraph(next, edges);
									}}
									className="rounded px-2 py-1 outline-none"
									style={{
										background: "var(--vf-surface-elevated)",
										border: "1px solid var(--vf-border)",
									}}
								/>
							</label>
							{Object.entries(selectedNode.data.config).map(([k, v]) => (
								<label key={k} className="flex flex-col gap-1">
									<span className="vf-mono">{k}</span>
									<input
										value={v}
										onChange={(e) => {
											const next = nodes.map((n) =>
												n.id === selectedNode.id
													? {
															...n,
															data: {
																...n.data,
																config: { ...n.data.config, [k]: e.target.value },
															},
														}
													: n,
											);
											setNodes(next);
											syncYAMLFromGraph(next, edges);
										}}
										className="vf-mono rounded px-2 py-1 outline-none"
										style={{
											background: "var(--vf-surface-elevated)",
											border: "1px solid var(--vf-border)",
										}}
									/>
								</label>
							))}
						</div>
					)}
				</Panel>
			</div>

			{showYAML && (
				<Panel
					title="Workflow YAML (UI-Agnostic Core Schema)"
					actions={<ActionButton onClick={applyYAML}>Apply YAML</ActionButton>}
				>
					<textarea
						value={yamlText}
						onChange={(e) => setYamlText(e.target.value)}
						className="vf-mono h-56 w-full rounded p-2.5 text-xs outline-none"
						style={{ background: "var(--vf-bg)", border: "1px solid var(--vf-border)" }}
					/>
				</Panel>
			)}
		</div>
	);
}
