import { ActionButton, type Locale, SimpleTooltip, toast } from "@vflow/ui";
import {
	NODE_CATALOG,
	parseWorkflowYAML,
	type RFEdge,
	type RFNode,
	type RFNodeData,
	reactFlowToWorkflow,
	serializeWorkflowYAML,
} from "@vflow/workflow-schema";
import type { Node } from "@xyflow/react";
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
import { useCallback, useMemo, useState } from "react";
import { AppTopbar } from "../components/AppTopbar.js";
import { RunDetailsPanels } from "../components/RunDetailsPanels.js";
import { WORKFLOW_NODE_ARCHETYPE } from "../components/WorkflowNodes.js";
import {
	WorkflowCanvas,
	WorkflowInspector,
	WorkflowNodePalette,
	WorkflowNodeVisual,
	WorkflowYamlPanel,
} from "../components/WorkflowPanels.js";
import { useWorkflowGraphState } from "../components/workflow/useWorkflowGraphState.js";
import { StudioSection, SubLabel } from "./StudioSection.js";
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

	// Section 15: Live Mini Workflow Designer state (shared graph hook)
	const [showYaml, setShowYaml] = useState(false);
	const [yamlText, setYamlText] = useState(() => serializeWorkflowYAML(MOCK_MINI_WORKFLOW));

	const syncYaml = useCallback((nextNodes: Node<RFNodeData>[], nextEdges: RFEdge[]) => {
		const schema = reactFlowToWorkflow(nextNodes as unknown as RFNode[], nextEdges, {
			name: MOCK_MINI_WORKFLOW.name,
		});
		setYamlText(serializeWorkflowYAML(schema));
	}, []);

	const wfGraph = useWorkflowGraphState({
		initialSchema: MOCK_MINI_WORKFLOW,
		initialSelectedNodeId: "n3",
		onGraphMutated: syncYaml,
	});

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
												aria-label={item.label}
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
				sourceHint="apps/web/src/components/RunDetailsPanels.tsx · packages/ui/src/components/DiffViewer.tsx · AnsiLogConsole.tsx"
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
					<div>
						<SubLabel
							name="10 Arquetipos Geométricos de Nodo (WorkflowNodeVisual)"
							description="Cada uno de los 10 tipos tiene silueta geométrica propia, borde y jerarquía visual"
						/>
						<div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
							{NODE_CATALOG.map((entry) => (
								<div key={entry.type} className="flex flex-col gap-1.5">
									<WorkflowNodeVisual
										nodeType={entry.type}
										label={entry.label}
										config={entry.defaultConfig}
										selected={entry.type === "agent"}
										runStatus={entry.type === "task" ? "running" : undefined}
									/>
									<span
										className="vf-mono px-1 text-[10px]"
										style={{ color: "var(--vf-text-muted)" }}
									>
										{WORKFLOW_NODE_ARCHETYPE[entry.type].shapeName[locale === "es" ? "es" : "en"]}
									</span>
								</div>
							))}
						</div>
					</div>

					<div className="flex items-center justify-between gap-2">
						<SubLabel
							name="WorkflowNodePalette + WorkflowCanvas + WorkflowInspector"
							description="Aristas gruesas direccionales (3.5px / 4.5px), gradiente origen→destino, toolbar flotante y navegación conectada"
						/>
						<ActionButton
							size="sm"
							variant={showYaml ? "primary" : "default"}
							icon={<Code2 size={12} />}
							onClick={() => setShowYaml((v) => !v)}
						>
							{showYaml ? "Ocultar YAML" : "Ver WorkflowYamlPanel"}
						</ActionButton>
					</div>

					<div className="grid grid-cols-1 items-stretch gap-3 lg:grid-cols-[220px_1fr_256px]">
						<WorkflowNodePalette
							locale={locale === "es" ? "es" : "en"}
							onDragStart={(e, entry) => {
								e.dataTransfer.setData("application/vflow-node-type", entry.type);
							}}
							onAddNode={(entry) => wfGraph.addNode(entry.type)}
						/>

						<WorkflowCanvas
							locale={locale === "es" ? "es" : "en"}
							theme={theme}
							nodes={wfGraph.nodes}
							edges={wfGraph.edges}
							onNodesChange={wfGraph.onNodesChange}
							onEdgesChange={wfGraph.onEdgesChange}
							onNodeDragStop={wfGraph.onNodeDragStop}
							onDelete={wfGraph.onDelete}
							onConnect={wfGraph.onConnect}
							onNodeClick={(nodeId) => {
								wfGraph.setSelectedNodeId(nodeId);
								wfGraph.setSelectedEdgeId("");
							}}
							onEdgeClick={(edgeId) => {
								wfGraph.setSelectedEdgeId(edgeId);
								wfGraph.setSelectedNodeId("");
							}}
							onPaneClick={() => {
								wfGraph.setSelectedNodeId("");
								wfGraph.setSelectedEdgeId("");
							}}
							onDropNodeType={(nodeType, position) =>
								wfGraph.addNode(nodeType, { x: position.x - 80, y: position.y - 24 })
							}
							onAutoLayout={() => wfGraph.applyAutoLayout({ name: MOCK_MINI_WORKFLOW.name })}
							className="h-full min-h-[560px]"
						/>

						<WorkflowInspector
							locale={locale === "es" ? "es" : "en"}
							agents={MOCK_AGENTS}
							nodes={wfGraph.nodes}
							edges={wfGraph.edges}
							selectedNode={wfGraph.selectedNode}
							selectedEdge={wfGraph.selectedEdge}
							onSelectNode={(nodeId) => {
								wfGraph.setSelectedNodeId(nodeId);
								wfGraph.setSelectedEdgeId("");
							}}
							onSelectEdge={(edgeId) => {
								wfGraph.setSelectedEdgeId(edgeId);
								wfGraph.setSelectedNodeId("");
							}}
							onUpdateEdgeCondition={wfGraph.updateEdgeCondition}
							onDeleteEdge={wfGraph.deleteEdge}
							onUpdateNodeLabel={wfGraph.updateNodeLabel}
							onUpdateNodeConfig={wfGraph.updateNodeConfig}
							onDeleteNode={wfGraph.deleteNode}
						/>
					</div>

					{showYaml && (
						<WorkflowYamlPanel
							locale={locale === "es" ? "es" : "en"}
							yamlText={yamlText}
							onYamlChange={setYamlText}
							onApply={() => {
								try {
									const parsed = parseWorkflowYAML(yamlText);
									wfGraph.loadSchema(parsed);
									toast.success("YAML aplicado al canvas");
								} catch (err) {
									toast.error(err instanceof Error ? err.message : "YAML inválido");
								}
							}}
						/>
					)}
				</div>
			</StudioSection>
		</>
	);
}
