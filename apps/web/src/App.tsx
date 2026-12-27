import { useQuery, useQueryClient } from "@tanstack/react-query";
import { EventStreamClient } from "@vflow/api-client";
import {
	ActionButton,
	type CommandItem,
	CommandPalette,
	ErrorAlert,
	IconWell,
	SimpleTooltip,
	Toaster,
	t,
	toast,
} from "@vflow/ui";
import {
	Activity,
	Bot,
	FolderGit2,
	GitBranch,
	Globe,
	LayoutDashboard,
	Moon,
	ScanSearch,
	Settings,
	ShieldAlert,
	ShieldCheck,
	Sun,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { ApprovalDrawer } from "./components/ApprovalDrawer.js";
import { AppTopbar } from "./components/AppTopbar.js";
import { apiClient, type SectionId, useAppStore } from "./store/appStore.js";
import { bootstrapDaemonConnection, isTauriRuntime } from "./store/daemonConnection.js";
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

const INVALIDATE_KEY_MAP: Record<string, string[][]> = {
	"approval.": [["approvals"], ["audit"]],
	"capability.": [["capabilities"], ["approvals"]],
	"run.": [["runs"], ["run-diff"], ["run-report"]],
	"task.": [["tasks"]],
	"execution.": [["executions"]],
	"verification.": [["run-report"], ["runs"]],
	"workspace.": [["project-status"], ["run-diff"]],
	"workflow.": [["workflows"]],
	"agent.": [["agents"]],
	"project.": [["projects"], ["project-status"]],
	"policy.": [["policies"]],
	"audit.": [["audit"]],
};

export function App() {
	const qc = useQueryClient();
	const {
		section,
		theme,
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
		setPaletteOpen,
		setWsState,
		setDaemonError,
		openApprovalDrawer,
		setSelectedProjectId,
		pushEvent,
	} = useAppStore();
	const [isCompactViewport, setIsCompactViewport] = useState(
		() => typeof window !== "undefined" && window.innerWidth < 1120,
	);
	const effectiveSidebarCollapsed = sidebarCollapsed || isCompactViewport;

	const {
		data: projects = [],
		isSuccess: projectsLoaded,
		error: projectsErr,
	} = useQuery({
		queryKey: ["projects"],
		queryFn: () => apiClient.listProjects(),
	});
	const { data: approvals = [] } = useQuery({
		queryKey: ["approvals", "pending"],
		queryFn: () => apiClient.listApprovals("pending"),
		refetchInterval: 5000,
	});
	const streamRef = useRef<EventStreamClient | null>(null);

	// Clear stale selectedProjectId from localStorage if that project no longer exists.
	useEffect(() => {
		if (projectsLoaded && selectedProjectId && !projects.some((p) => p.id === selectedProjectId)) {
			setSelectedProjectId("");
		}
	}, [projectsLoaded, projects, selectedProjectId, setSelectedProjectId]);

	// Auto-collapse sidebar below 1120px in local state without overwriting persisted preference.
	useEffect(() => {
		const onResize = () => {
			setIsCompactViewport(window.innerWidth < 1120);
		};
		onResize();
		window.addEventListener("resize", onResize);
		return () => window.removeEventListener("resize", onResize);
	}, []);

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

	// Real-time WebSocket stream with debounced targeted query invalidation (StrictMode-safe).
	useEffect(() => {
		let cancelled = false;
		const pendingKeys = new Map<string, string[]>();
		let flushTimer: ReturnType<typeof setTimeout> | null = null;

		const flushInvalidations = () => {
			flushTimer = null;
			if (cancelled || pendingKeys.size === 0) return;
			const keys = Array.from(pendingKeys.values());
			pendingKeys.clear();
			for (const queryKey of keys) {
				void qc.invalidateQueries({ queryKey });
			}
		};

		const stream = new EventStreamClient({
			initialSeq: useAppStore.getState().liveEvents.reduce((max, e) => Math.max(max, e.seq), 0),
			urlForAfterSeq: (seq) => apiClient.buildEventsWebSocketUrl(seq),
			onEvent: (evt) => {
				pushEvent(evt);
				for (const [prefix, keys] of Object.entries(INVALIDATE_KEY_MAP)) {
					if (evt.type.startsWith(prefix)) {
						for (const k of keys) {
							pendingKeys.set(k.join(":"), k);
						}
					}
				}
				if (pendingKeys.size > 0 && !flushTimer) {
					flushTimer = setTimeout(flushInvalidations, 150);
				}
			},
			onStateChange: (state) => {
				if (!cancelled) setWsState(state);
			},
		});
		streamRef.current = stream;
		const initialWsUrl = apiClient.buildEventsWebSocketUrl(0);
		if (daemonError || !/^wss?:\/\//i.test(initialWsUrl)) {
			setWsState("closed");
			return;
		}
		const startTimer = setTimeout(() => {
			if (!cancelled) stream.start();
		}, 0);
		return () => {
			cancelled = true;
			clearTimeout(startTimer);
			if (flushTimer) clearTimeout(flushTimer);
			streamRef.current = null;
			stream.stop();
		};
	}, [daemonError, pushEvent, qc, setWsState]);

	const retryDaemon = async () => {
		try {
			const inTauri = isTauriRuntime();
			const ok = await bootstrapDaemonConnection(apiClient);
			if (inTauri && !ok) {
				setDaemonError("daemon_bootstrap_failed");
				return;
			}
			setDaemonError(null);
			streamRef.current?.reconnectNow();
			await qc.invalidateQueries();
		} catch (err) {
			const msg = err instanceof Error ? err.message : "daemon_bootstrap_failed";
			setDaemonError(msg);
			toast.error(msg);
		}
	};

	const paletteItems = useMemo<CommandItem[]>(() => {
		if (!paletteOpen) return [];
		return [
			...NAV_ITEMS.map((item) => {
				const NavIcon = item.icon;
				return {
					id: `nav-${item.id}`,
					label: t(locale, item.key),
					group: t(locale, "group_navigation"),
					icon: <NavIcon size={14} />,
					onSelect: () => setSection(item.id),
				};
			}),
			{
				id: "act-detect-agents",
				label: t(locale, "detect_agents"),
				group: t(locale, "group_actions"),
				icon: <Bot size={14} />,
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
							icon: <ScanSearch size={14} />,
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
				icon: <ShieldAlert size={14} />,
				onSelect: () => openApprovalDrawer(approvals[0]?.id ?? null),
			},
			{
				id: "act-theme",
				label: t(locale, "toggle_theme"),
				group: t(locale, "group_preferences"),
				icon: theme === "dark" ? <Sun size={14} /> : <Moon size={14} />,
				onSelect: toggleTheme,
			},
			{
				id: "act-lang",
				label: t(locale, "switch_lang"),
				group: t(locale, "group_preferences"),
				icon: <Globe size={14} />,
				onSelect: toggleLocale,
			},
		];
	}, [
		paletteOpen,
		locale,
		theme,
		selectedProjectId,
		approvals,
		setSection,
		openApprovalDrawer,
		toggleTheme,
		toggleLocale,
		qc,
	]);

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

			<AppTopbar
				locale={locale}
				theme={theme}
				wsState={wsState}
				selectedProjectId={selectedProjectId}
				projects={projects}
				approvals={approvals}
				onToggleSidebar={toggleSidebar}
				onSelectProject={setSelectedProjectId}
				onOpenApprovals={openApprovalDrawer}
				onOpenPalette={() => setPaletteOpen(true)}
				onToggleTheme={toggleTheme}
				onToggleLocale={toggleLocale}
			/>

			<div className="flex min-h-0 flex-1 overflow-hidden">
				{/* Collapsible Sidebar */}
				<aside
					className="flex shrink-0 flex-col justify-between p-2.5 transition-all duration-150"
					style={{
						width: effectiveSidebarCollapsed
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
									className={`vf-nav-item w-full cursor-pointer text-left ${active ? "vf-nav-item-active" : ""} ${effectiveSidebarCollapsed ? "justify-center px-0" : ""}`}
								>
									<Icon size={16} aria-hidden="true" className="shrink-0" />
									{!effectiveSidebarCollapsed && <span className="truncate">{label}</span>}
								</button>
							);
							return effectiveSidebarCollapsed ? (
								<SimpleTooltip key={item.id} label={label}>
									{btn}
								</SimpleTooltip>
							) : (
								btn
							);
						})}
					</nav>
					{!effectiveSidebarCollapsed && (
						<div
							className="flex items-center gap-2 rounded-md px-2.5 py-2 text-xs"
							style={{
								background: "var(--vf-surface-elevated)",
								border: "1px solid var(--vf-border-subtle)",
								color: "var(--vf-text-muted)",
							}}
						>
							<ShieldCheck
								size={13}
								aria-hidden="true"
								style={{ color: "var(--vf-succeeded)" }}
								className="shrink-0"
							/>
							<span className="truncate">{t(locale, "subtitle")}</span>
						</div>
					)}
				</aside>

				{/* Main Area */}
				<main
					id="vf-main"
					className={`vf-canvas-shell flex min-w-0 flex-1 flex-col ${section === "workflows" ? "overflow-hidden" : "overflow-auto"}`}
				>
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
							className="mx-4 mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md px-3.5 py-2 text-sm font-medium"
							style={{
								background: "var(--vf-approval-bg)",
								border: "1px solid var(--vf-approval-border)",
							}}
						>
							<div className="flex items-center gap-2.5">
								<IconWell tone="approval" size="sm">
									<ShieldAlert size={14} />
								</IconWell>
								<span className="vf-tabular">
									{approvals.length} — {t(locale, "pending_banner")}
								</span>
							</div>
							<ActionButton
								variant="amber"
								size="sm"
								onClick={() => openApprovalDrawer(approvals[0]?.id ?? null)}
							>
								{t(locale, "review_now")}
							</ActionButton>
						</div>
					)}

					<div
						className={
							section === "workflows"
								? "flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden p-3 md:p-3.5"
								: "min-w-0 flex-1 p-4 md:p-5"
						}
					>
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
