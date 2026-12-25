import {
	ActionButton,
	getWorkflowNodeTone,
	IconWell,
	type Locale,
	SimpleTooltip,
	StatusBadge,
	TONE_VARS,
	toast,
	WorkflowNodeIcon,
} from "@vflow/ui";
import {
	NODE_CATALOG,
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
import {
	Activity,
	Bot,
	Code2,
	FolderGit2,
	GitBranch,
	LayoutDashboard,
	Settings,
	ShieldCheck,
} from "lucide-react";
import { useMemo, useState } from "react";
import { AppTopbar } from "../components/AppTopbar.js";
import { RunDetailsPanels } from "../components/RunDetailsPanels.js";
import {
	VFlowNodeCard,
	WorkflowInspector,
	WorkflowNodePalette,
	WorkflowYamlPanel,
} from "../components/WorkflowPanels.js";
import { StudioSection } from "./StudioSection.js";
import {
	MOCK_AGENTS,
	MOCK_APPROVALS,
	MOCK_DIFF,
	MOCK_EVENTS,
	MOCK_MINI_WORKFLOW,
	MOCK_PROJECTS,
	MOCK_REPORT,
} from "./studioFixtures.js";
import type { SectionReview } from "./tokenPresets.js";

const SHELL_NAV = [
	{ id: "overview", label: "Overview", icon: LayoutDashboard },
	{ id: "projects", label: "Projects", icon: FolderGit2 },
	{ id: "tasks", label: "Tasks & Runs", icon: Activity },
	{ id: "workflows", label: "Workflows", icon: GitBranch },
	{ id: "agents", label: "Agents", icon: Bot },
	{ id: "capabilities", label: "Capability Hub", icon: ShieldCheck },
	{ id: "settings", label: "Settings & Audit", icon: Settings },
];

export function OrganismSections({
	locale,
	theme,
	reviews,
	onChangeReview,
}: {
	locale: Locale;
	theme: "dark" | "light";
	reviews: Record<string, SectionReview>;
	onChangeReview: (id: string, next: SectionReview) => void;
}) {
	const getRev = (id: string): SectionReview => reviews[id] ?? { status: "pending", note: "" };

	// Section 13: App Shell local preview state
	const [wsState, setWsState] = useState<"open" | "connecting" | "closed">("open");
	const [showApprovals, setShowApprovals] = useState(true);
	const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
	const [activeNav, setActiveNav] = useState("overview");
	const [shellProject, setShellProject] = useState(MOCK_PROJECTS[0]?.id ?? "");

	// Section 14: RunDetailsPanels local state
	const [logTab, setLogTab] = useState<"timeline" | "ansi">("timeline");
	const [eventFilter, setEventFilter] = useState("");
	const filteredEvents = useMemo(() => {
		if (!eventFilter.trim()) return MOCK_EVENTS;
		return MOCK_EVENTS.filter((e) =>
			`${e.type} ${e.actor} ${e.payload?.message ?? ""}`
				.toLowerCase()
				.includes(eventFilter.toLowerCase()),
		);
	}, [eventFilter]);

	// Section 15: Live Mini Workflow Designer state
	const initialRf = useMemo(() => workflowToReactFlow(MOCK_MINI_WORKFLOW), []);
	const [nodes, setNodes, onNodesChange] = useNodesState<Node<RFNodeData>>(
		initialRf.nodes as Node<RFNodeData>[],
	);
	const [edges, setEdges, onEdgesChange] = useEdgesState<RFEdge>(initialRf.edges);
	const [selectedNodeId, setSelectedNodeId] = useState("n3");
	const [selectedEdgeId, setSelectedEdgeId] = useState("");
	const [showYaml, setShowYaml] = useState(false);
	const [yamlText, setYamlText] = useState(() => serializeWorkflowYAML(MOCK_MINI_WORKFLOW));
	const nodeTypes = useMemo(() => ({ vflow: VFlowNodeCard }), []);

	const syncYaml = (nextNodes: Node<RFNodeData>[], nextEdges: RFEdge[]) => {
		const schema = reactFlowToWorkflow(nextNodes as unknown as RFNode[], nextEdges, {
			name: MOCK_MINI_WORKFLOW.name,
		});
		setYamlText(serializeWorkflowYAML(schema));
	};

	const onConnect = (params: Connection) => {
		setEdges((eds) => {
			const next = addEdge(
				{ id: `e-${params.source}-${params.target}-${Date.now()}`, ...params },
				eds,
			);
			syncYaml(nodes, next);
			return next;
		});
	};

	const selectedNode = nodes.find((n) => n.id === selectedNodeId);
	const selectedEdge = edges.find((e) => e.id === selectedEdgeId);

	return (
		<>
			<StudioSection
				id="organisms-shell"
				tier="organisms"
				title="13. App Shell: AppTopbar & Sidebar Colapsable"
				description="Marco real de la aplicación con selector de proyecto, estado WebSocket, contador de gate y rail colapsable."
				sourceHint="apps/web/src/components/AppTopbar.tsx · apps/web/src/App.tsx"
				tokensUsed={["--vf-c-topbar-height", "--vf-c-sidebar-width", ".vf-nav-item-active"]}
				review={getRev("organisms-shell")}
				onChangeReview={(next) => onChangeReview("organisms-shell", next)}
			>
				<div className="flex flex-col gap-3">
					<div className="flex flex-wrap items-center gap-2 text-sm">
						<span className="vf-mono text-xs" style={{ color: "var(--vf-text-muted)" }}>
							Simular WS:
						</span>
						{(["open", "connecting", "closed"] as const).map((st) => (
							<ActionButton
								key={st}
								size="sm"
								variant={wsState === st ? "primary" : "default"}
								onClick={() => setWsState(st)}
							>
								{st}
							</ActionButton>
						))}
						<ActionButton
							size="sm"
							variant={showApprovals ? "amber" : "default"}
							onClick={() => setShowApprovals((v) => !v)}
						>
							Approvals: {showApprovals ? 2 : 0}
						</ActionButton>
						<ActionButton size="sm" onClick={() => setSidebarCollapsed((v) => !v)}>
							Sidebar: {sidebarCollapsed ? "Colapsada (60px)" : "Expandida"}
						</ActionButton>
					</div>

					<div
						className="overflow-hidden rounded-md"
						style={{ border: "1px solid var(--vf-border)", background: "var(--vf-bg)" }}
					>
						<AppTopbar
							locale={locale}
							theme={theme}
							wsState={wsState}
							selectedProjectId={shellProject}
							projects={MOCK_PROJECTS}
							approvals={showApprovals ? MOCK_APPROVALS : []}
							onToggleSidebar={() => setSidebarCollapsed((v) => !v)}
							onSelectProject={setShellProject}
							onOpenApprovals={() => toast.info("Click en botón de aprobaciones")}
							onOpenPalette={() => toast.info("Click en Ctrl+K")}
							onToggleTheme={() => toast.info("Usa el toggle del Studio en el inspector")}
							onToggleLocale={() => toast.info("Usa el toggle ES/EN del Studio en el inspector")}
						/>
						<div className="flex min-h-[240px]">
							<aside
								className="flex shrink-0 flex-col justify-between p-2 transition-all duration-150"
								style={{
									width: sidebarCollapsed
										? "var(--vf-c-sidebar-collapsed-width)"
										: "var(--vf-c-sidebar-width)",
									background: "var(--vf-surface)",
									borderRight: "1px solid var(--vf-border)",
								}}
							>
								<nav className="flex flex-col gap-1" aria-label="Shell preview nav">
									{SHELL_NAV.map((item) => {
										const Icon = item.icon;
										const active = activeNav === item.id;
										const btn = (
											<button
												key={item.id}
												type="button"
												onClick={() => setActiveNav(item.id)}
												className={`vf-nav-item w-full cursor-pointer text-left ${active ? "vf-nav-item-active" : ""} ${sidebarCollapsed ? "justify-center px-0" : ""}`}
											>
												<Icon size={15} aria-hidden="true" className="shrink-0" />
												{!sidebarCollapsed && <span className="truncate">{item.label}</span>}
											</button>
										);
										return sidebarCollapsed ? (
											<SimpleTooltip key={item.id} label={item.label}>
												{btn}
											</SimpleTooltip>
										) : (
											btn
										);
									})}
								</nav>
							</aside>
							<div className="vf-canvas-shell flex flex-1 items-center justify-center p-4 text-sm">
								<span className="vf-mono" style={{ color: "var(--vf-text-muted)" }}>
									Vista activa: <strong style={{ color: "var(--vf-text)" }}>{activeNav}</strong>
								</span>
							</div>
						</div>
					</div>
				</div>
			</StudioSection>

			<StudioSection
				id="organisms-run-monitor"
				tier="organisms"
				title="14. RunDetailsPanels: Timeline, Consola ANSI, DiffViewer & VerificationReport"
				description="Organismo completo de inspección de ejecuciones usado en TasksMonitorView."
				sourceHint="apps/web/src/components/RunDetailsPanels.tsx · packages/ui/src/components/DiffAndConsole.tsx"
				tokensUsed={["--vf-console-bg", "--vf-diff-add-bg", "--vf-diff-del-bg", "--vf-verifying-*"]}
				review={getRev("organisms-run-monitor")}
				onChangeReview={(next) => onChangeReview("organisms-run-monitor", next)}
			>
				<RunDetailsPanels
					locale={locale}
					logTab={logTab}
					onLogTabChange={setLogTab}
					eventFilter={eventFilter}
					onEventFilterChange={setEventFilter}
					filteredEvents={filteredEvents}
					diff={MOCK_DIFF}
					report={MOCK_REPORT}
				/>
			</StudioSection>

			<StudioSection
				id="organisms-workflow"
				tier="organisms"
				title="15. Workflow Designer: 10 Nodos, Canvas React Flow, Palette & Inspector"
				description="Todos los 10 tipos de nodo en tarjeta + lienzo interactivo real con MiniMap, Controls e Inspector."
				sourceHint="apps/web/src/components/WorkflowPanels.tsx · apps/web/src/index.css (.react-flow__*)"
				tokensUsed={[".react-flow__controls", ".react-flow__handle", ".react-flow__edge-path"]}
				review={getRev("organisms-workflow")}
				onChangeReview={(next) => onChangeReview("organisms-workflow", next)}
			>
				<div className="flex flex-col gap-4">
					<div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
						{NODE_CATALOG.map((entry, idx) => {
							const tone = getWorkflowNodeTone(entry.type);
							const v = TONE_VARS[tone];
							const selected = idx === 1;
							return (
								<div
									key={entry.type}
									className="relative overflow-hidden rounded-md px-3 py-2"
									style={{
										background: "var(--vf-surface-elevated)",
										border: `1.5px solid ${selected ? "var(--vf-accent)" : v.border}`,
										boxShadow: selected
											? "0 0 0 3px var(--vf-accent-glow), var(--vf-shadow-md)"
											: "var(--vf-shadow-sm)",
									}}
								>
									<span
										aria-hidden="true"
										className="absolute inset-y-0 left-0 w-[3px]"
										style={{ background: v.solid }}
									/>
									<div className="flex items-center gap-2 pl-1">
										<IconWell tone={tone} size="sm">
											<WorkflowNodeIcon type={entry.type} size={13} />
										</IconWell>
										<div className="min-w-0">
											<div
												className="vf-mono text-xs font-semibold uppercase"
												style={{ color: v.fg }}
											>
												{entry.type}
											</div>
											<div className="truncate text-sm font-semibold">{entry.label}</div>
										</div>
									</div>
									{idx === 2 && (
										<div className="mt-1.5 pl-1">
											<StatusBadge status="running" />
										</div>
									)}
								</div>
							);
						})}
					</div>

					<div className="flex items-center justify-between gap-2">
						<span className="vf-mono text-xs" style={{ color: "var(--vf-text-muted)" }}>
							Canvas interactivo (haz clic en un nodo o arista para editarlo en el Inspector)
						</span>
						<ActionButton
							size="sm"
							variant={showYaml ? "primary" : "default"}
							icon={<Code2 size={12} />}
							onClick={() => setShowYaml((v) => !v)}
						>
							{showYaml ? "Ocultar YAML" : "Ver WorkflowYamlPanel"}
						</ActionButton>
					</div>

					<div className="grid grid-cols-1 gap-3 md:grid-cols-[190px_1fr_230px]">
						<WorkflowNodePalette
							locale={locale === "es" ? "es" : "en"}
							onDragStart={(e, entry) => {
								e.dataTransfer.setData("application/vflow-node-type", entry.type);
							}}
							onAddNode={(entry) => {
								const id = `n-${nodes.length + 1}`;
								const next: Node<RFNodeData>[] = [
									...nodes,
									{
										id,
										type: "vflow",
										position: { x: 80 + (nodes.length % 3) * 180, y: 60 + nodes.length * 40 },
										data: {
											nodeType: entry.type,
											label: entry.label,
											config: { ...entry.defaultConfig },
										},
									},
								];
								setNodes(next);
								setSelectedNodeId(id);
								syncYaml(next, edges);
							}}
						/>

						<div
							className="h-[360px] overflow-hidden rounded-lg"
							style={{
								border: "1px solid var(--vf-border)",
								background: "var(--vf-surface-sunken)",
							}}
						>
							<ReactFlow
								className={theme}
								nodes={nodes}
								edges={edges}
								nodeTypes={nodeTypes}
								onNodesChange={onNodesChange}
								onEdgesChange={onEdgesChange}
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
							locale={locale === "es" ? "es" : "en"}
							agents={MOCK_AGENTS}
							selectedNode={selectedNode}
							selectedEdge={selectedEdge}
							onUpdateEdgeCondition={(edgeId, cond) => {
								const next = edges.map((ed) => (ed.id === edgeId ? { ...ed, label: cond } : ed));
								setEdges(next);
								syncYaml(nodes, next);
							}}
							onDeleteEdge={(edgeId) => {
								const next = edges.filter((ed) => ed.id !== edgeId);
								setEdges(next);
								setSelectedEdgeId("");
								syncYaml(nodes, next);
							}}
							onUpdateNodeLabel={(nodeId, label) => {
								const next = nodes.map((n) =>
									n.id === nodeId ? { ...n, data: { ...n.data, label } } : n,
								);
								setNodes(next);
								syncYaml(next, edges);
							}}
							onUpdateNodeConfig={(nodeId, key, value) => {
								const next = nodes.map((n) =>
									n.id === nodeId
										? { ...n, data: { ...n.data, config: { ...n.data.config, [key]: value } } }
										: n,
								);
								setNodes(next);
								syncYaml(next, edges);
							}}
							onDeleteNode={(nodeId) => {
								const nextNodes = nodes.filter((n) => n.id !== nodeId);
								const nextEdges = edges.filter((e) => e.source !== nodeId && e.target !== nodeId);
								setNodes(nextNodes);
								setEdges(nextEdges);
								setSelectedNodeId("");
								syncYaml(nextNodes, nextEdges);
							}}
						/>
					</div>

					{showYaml && (
						<WorkflowYamlPanel
							locale={locale === "es" ? "es" : "en"}
							yamlText={yamlText}
							onYamlChange={setYamlText}
							onApply={() => toast.info("YAML sincronizado en vista previa")}
						/>
					)}
				</div>
			</StudioSection>
		</>
	);
}
