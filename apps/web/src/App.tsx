import { useQuery, useQueryClient } from "@tanstack/react-query";
import { EventStreamClient } from "@vflow/api-client";
import {
	ActionButton,
	type CommandItem,
	CommandPalette,
	ErrorAlert,
	SimpleTooltip,
	Toaster,
	t,
	toast,
} from "@vflow/ui";
import {
	Activity,
	AlertTriangle,
	Bot,
	FolderGit2,
	GitBranch,
	LayoutDashboard,
	PanelLeft,
	Search,
	Settings,
	ShieldCheck,
} from "lucide-react";
import { useEffect } from "react";
import { ApprovalDrawer } from "./components/ApprovalDrawer.js";
import { apiClient, type SectionId, useAppStore } from "./store/appStore.js";
import { bootstrapDaemonConnection } from "./store/daemonConnection.js";
import { AgentsView } from "./views/AgentsView.js";
import { CapabilityHubView } from "./views/CapabilityHubView.js";
import { OverviewView } from "./views/OverviewView.js";
import { ProjectsView } from "./views/ProjectsView.js";
import { SettingsAuditView } from "./views/SettingsAuditView.js";
import { TasksMonitorView } from "./views/TasksMonitorView.js";
import { WorkflowsView } from "./views/WorkflowsView.js";

const NAV_ITEMS: Array<{ id: SectionId; key: Parameters<typeof t>[1]; icon: typeof Activity }> = [
	{ id: "overview", key: "nav_overview", icon: LayoutDashboard },
	{ id: "projects", key: "nav_projects", icon: FolderGit2 },
	{ id: "tasks", key: "nav_tasks", icon: Activity },
	{ id: "workflows", key: "nav_workflows", icon: GitBranch },
	{ id: "agents", key: "nav_agents", icon: Bot },
	{ id: "capabilities", key: "nav_capabilities", icon: ShieldCheck },
	{ id: "settings", key: "nav_settings", icon: Settings },
];

const INVALIDATE_PREFIXES = [
	"approval.",
	"capability.",
	"run.",
	"task.",
	"execution.",
	"verification.",
	"workspace.",
];

export function App() {
	const qc = useQueryClient();
	const {
		section,
		locale,
		sidebarCollapsed,
		paletteOpen,
		wsState,
		daemonError,
		selectedProjectId,
		setSection,
		toggleTheme,
		toggleLocale,
		toggleSidebar,
		setSidebarCollapsed,
		setPaletteOpen,
		setWsState,
		setDaemonError,
		openApprovalDrawer,
		setSelectedProjectId,
		pushEvent,
	} = useAppStore();

	const { data: projects = [], error: projectsErr } = useQuery({
		queryKey: ["projects"],
		queryFn: () => apiClient.listProjects(),
	});
	const { data: approvals = [] } = useQuery({
		queryKey: ["approvals", "pending"],
		queryFn: () => apiClient.listApprovals("pending"),
		refetchInterval: 5000,
	});

	// Auto-collapse sidebar below 1120px so 960x640 Tauri minWidth stays spacious.
	useEffect(() => {
		const onResize = () => {
			if (window.innerWidth < 1120) {
				setSidebarCollapsed(true);
			}
		};
		onResize();
		window.addEventListener("resize", onResize);
		return () => window.removeEventListener("resize", onResize);
	}, [setSidebarCollapsed]);

	// Ctrl+K / Cmd+K global Command Palette shortcut.
	useEffect(() => {
		const onKeyDown = (e: KeyboardEvent) => {
			if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
				e.preventDefault();
				setPaletteOpen(!useAppStore.getState().paletteOpen);
			}
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, [setPaletteOpen]);

	// Real-time WebSocket stream with automatic after_seq reconnection (StrictMode-safe).
	useEffect(() => {
		let cancelled = false;
		const stream = new EventStreamClient({
			urlForAfterSeq: (seq) => apiClient.buildEventsWebSocketUrl(seq),
			onEvent: (evt) => {
				pushEvent(evt);
				if (INVALIDATE_PREFIXES.some((prefix) => evt.type.startsWith(prefix))) {
					void qc.invalidateQueries();
				}
			},
			onStateChange: (state) => {
				if (!cancelled) setWsState(state);
			},
		});
		const startTimer = setTimeout(() => {
			if (!cancelled) stream.start();
		}, 0);
		return () => {
			cancelled = true;
			clearTimeout(startTimer);
			stream.stop();
		};
	}, [pushEvent, qc, setWsState]);

	const retryDaemon = async () => {
		await bootstrapDaemonConnection(apiClient);
		setDaemonError(null);
		await qc.invalidateQueries();
	};

	const wsLabel =
		wsState === "open"
			? t(locale, "ws_connected")
			: wsState === "connecting"
				? t(locale, "ws_connecting")
				: t(locale, "ws_disconnected");
	const wsDotColor =
		wsState === "open"
			? "var(--vf-succeeded)"
			: wsState === "connecting"
				? "var(--vf-approval)"
				: "var(--vf-failed)";

	const paletteItems: CommandItem[] = [
		...NAV_ITEMS.map((item) => ({
			id: `nav-${item.id}`,
			label: t(locale, item.key),
			group: t(locale, "group_navigation"),
			onSelect: () => setSection(item.id),
		})),
		{
			id: "act-detect-agents",
			label: t(locale, "detect_agents"),
			group: t(locale, "group_actions"),
			onSelect: () => {
				void apiClient
					.detectAgents()
					.then(() => {
						toast.success(t(locale, "agents_detected"));
						void qc.invalidateQueries({ queryKey: ["agents"] });
					})
					.catch((err: unknown) =>
						toast.error(err instanceof Error ? err.message : "Detect failed"),
					);
			},
		},
		...(selectedProjectId
			? [
					{
						id: "act-scan-caps",
						label: t(locale, "scan_caps"),
						group: t(locale, "group_actions"),
						onSelect: () => {
							void apiClient
								.triggerDiscoveryScan(selectedProjectId)
								.then((res) => {
									toast.success(
										`${t(locale, "scan_completed")} (${res.discovered} / ${res.quarantined})`,
									);
									void qc.invalidateQueries({ queryKey: ["capabilities"] });
								})
								.catch((err: unknown) =>
									toast.error(err instanceof Error ? err.message : "Scan failed"),
								);
						},
					},
				]
			: []),
		{
			id: "act-open-approvals",
			label: `${t(locale, "pending_approvals_title")} (${approvals.length})`,
			group: t(locale, "group_actions"),
			onSelect: () => openApprovalDrawer(approvals[0]?.id ?? null),
		},
		{
			id: "act-theme",
			label: t(locale, "toggle_theme"),
			group: t(locale, "group_preferences"),
			onSelect: toggleTheme,
		},
		{
			id: "act-lang",
			label: t(locale, "switch_lang"),
			group: t(locale, "group_preferences"),
			onSelect: toggleLocale,
		},
	];

	const showDaemonBanner = Boolean(daemonError || projectsErr);

	return (
		<div
			className="flex h-screen flex-col overflow-hidden"
			style={{ background: "var(--vf-bg)", color: "var(--vf-text)" }}
		>
			<a
				href="#vf-main"
				className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded focus:px-3 focus:py-1.5 focus:text-xs"
				style={{ background: "var(--vf-accent)", color: "var(--vf-on-accent)" }}
			>
				{t(locale, "skip_to_main")}
			</a>

			{/* Topbar 44px */}
			<header
				className="flex h-11 shrink-0 items-center justify-between gap-2 px-3"
				style={{ background: "var(--vf-surface)", borderBottom: "1px solid var(--vf-border)" }}
			>
				<div className="flex min-w-0 items-center gap-2">
					<button
						type="button"
						onClick={toggleSidebar}
						aria-label={t(locale, "collapse_sidebar")}
						className="cursor-pointer rounded p-1.5 hover:opacity-80"
						style={{ color: "var(--vf-text-muted)" }}
					>
						<PanelLeft size={16} aria-hidden="true" />
					</button>
					<span className="text-sm font-bold tracking-tight whitespace-nowrap">
						{t(locale, "brand")}
					</span>
					<select
						aria-label={t(locale, "active_project")}
						value={selectedProjectId}
						onChange={(e) => setSelectedProjectId(e.target.value)}
						className="vf-mono max-w-44 rounded px-2 py-1 text-xs"
						style={{
							background: "var(--vf-surface-elevated)",
							border: "1px solid var(--vf-border)",
							color: "var(--vf-text)",
						}}
					>
						<option value="">{t(locale, "all_projects")}</option>
						{projects.map((p) => (
							<option key={p.id} value={p.id}>
								{p.name}
							</option>
						))}
					</select>
				</div>

				<div className="flex shrink-0 items-center gap-2">
					<span
						className="inline-flex items-center gap-1.5 rounded px-2 py-1 text-[11px] font-medium"
						style={{
							background: "var(--vf-surface-elevated)",
							border: "1px solid var(--vf-border)",
						}}
					>
						<span
							className={`h-2 w-2 rounded-full ${wsState === "open" ? "" : "animate-pulse"}`}
							style={{ background: wsDotColor }}
							aria-hidden="true"
						/>
						<span className="hidden sm:inline">{wsLabel}</span>
					</span>

					{approvals.length > 0 && (
						<ActionButton
							variant="amber"
							ariaLabel={`${approvals.length} ${t(locale, "kpi_approvals")}`}
							onClick={() => openApprovalDrawer(approvals[0]?.id ?? null)}
						>
							<AlertTriangle size={13} aria-hidden="true" />
							<span className="vf-tabular">{approvals.length}</span>
						</ActionButton>
					)}

					<button
						type="button"
						onClick={() => setPaletteOpen(true)}
						className="vf-mono inline-flex cursor-pointer items-center gap-1.5 rounded px-2 py-1 text-[11px] hover:opacity-80"
						style={{
							background: "var(--vf-surface-elevated)",
							border: "1px solid var(--vf-border)",
							color: "var(--vf-text-muted)",
						}}
					>
						<Search size={12} aria-hidden="true" />
						<span>Ctrl+K</span>
					</button>

					<ActionButton onClick={toggleTheme}>{t(locale, "toggle_theme")}</ActionButton>
					<ActionButton onClick={toggleLocale}>{t(locale, "toggle_lang")}</ActionButton>
				</div>
			</header>

			<div className="flex min-h-0 flex-1 overflow-hidden">
				{/* Collapsible Sidebar */}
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
					<nav className="flex flex-col gap-1" aria-label={t(locale, "group_navigation")}>
						{NAV_ITEMS.map((item) => {
							const Icon = item.icon;
							const active = section === item.id;
							const label = t(locale, item.key);
							const btn = (
								<button
									key={item.id}
									type="button"
									aria-current={active ? "page" : undefined}
									aria-label={label}
									onClick={() => setSection(item.id)}
									className={`flex cursor-pointer items-center gap-2.5 rounded px-2.5 py-2 text-left text-xs font-medium transition-colors ${sidebarCollapsed ? "justify-center" : ""}`}
									style={{
										background: active ? "var(--vf-surface-elevated)" : "transparent",
										color: active ? "var(--vf-accent)" : "var(--vf-text)",
										border: active ? "1px solid var(--vf-border)" : "1px solid transparent",
									}}
								>
									<Icon size={16} aria-hidden="true" className="shrink-0" />
									{!sidebarCollapsed && <span className="truncate">{label}</span>}
								</button>
							);
							return sidebarCollapsed ? (
								<SimpleTooltip key={item.id} label={label}>
									{btn}
								</SimpleTooltip>
							) : (
								btn
							);
						})}
					</nav>
					{!sidebarCollapsed && (
						<div
							className="truncate px-2 py-2 text-[11px]"
							style={{ color: "var(--vf-text-muted)" }}
						>
							{t(locale, "subtitle")}
						</div>
					)}
				</aside>

				{/* Main Area */}
				<main id="vf-main" className="flex min-w-0 flex-1 flex-col overflow-auto">
					{showDaemonBanner && (
						<div className="px-4 pt-3">
							<ErrorAlert
								message={
									projectsErr instanceof Error
										? `${t(locale, "daemon_error_banner")} (${projectsErr.message})`
										: t(locale, "daemon_error_banner")
								}
								onRetry={() => void retryDaemon()}
								retryLabel={t(locale, "retry")}
							/>
						</div>
					)}

					{approvals.length > 0 && (
						<div
							aria-live="polite"
							className="mx-4 mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md px-3 py-2 text-xs font-medium"
							style={{
								background: "var(--vf-approval-tint)",
								border: "1px solid var(--vf-approval)",
							}}
						>
							<span className="vf-tabular">
								{approvals.length} — {t(locale, "pending_banner")}
							</span>
							<ActionButton
								variant="amber"
								onClick={() => openApprovalDrawer(approvals[0]?.id ?? null)}
							>
								{t(locale, "review_now")}
							</ActionButton>
						</div>
					)}

					<div className="min-w-0 flex-1 p-4">
						{section === "overview" && <OverviewView />}
						{section === "projects" && <ProjectsView />}
						{section === "tasks" && <TasksMonitorView />}
						{section === "workflows" && <WorkflowsView />}
						{section === "agents" && <AgentsView />}
						{section === "capabilities" && <CapabilityHubView />}
						{section === "settings" && <SettingsAuditView />}
					</div>
				</main>
			</div>

			<CommandPalette
				open={paletteOpen}
				onClose={() => setPaletteOpen(false)}
				items={paletteItems}
				placeholder={t(locale, "search_palette")}
				emptyLabel={t(locale, "command_empty")}
			/>
			<ApprovalDrawer approvals={approvals} />
			<Toaster />
		</div>
	);
}
