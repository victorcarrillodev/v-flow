import { useQuery, useQueryClient } from "@tanstack/react-query";
import { EventStreamClient } from "@vflow/api-client";
import { ActionButton, type CommandItem, CommandPalette, StatusBadge, t } from "@vflow/ui";
import {
	Activity,
	Bot,
	FolderGit2,
	GitBranch,
	LayoutDashboard,
	Settings,
	ShieldCheck,
} from "lucide-react";
import { useEffect } from "react";
import { apiClient, type SectionId, useAppStore } from "./store/appStore.js";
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

export function App() {
	const qc = useQueryClient();
	const {
		section,
		locale,
		paletteOpen,
		wsState,
		setSection,
		toggleTheme,
		toggleLocale,
		setPaletteOpen,
		setWsState,
		pushEvent,
	} = useAppStore();

	const { data: approvals = [] } = useQuery({
		queryKey: ["approvals", "pending"],
		queryFn: () => apiClient.listApprovals("pending"),
		refetchInterval: 5000,
	});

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

	// Real-time WebSocket stream with automatic after_seq reconnection.
	useEffect(() => {
		const stream = new EventStreamClient({
			urlForAfterSeq: (seq) => apiClient.buildEventsWebSocketUrl(seq),
			onEvent: (evt) => {
				pushEvent(evt);
				if (evt.type.startsWith("approval.") || evt.type.startsWith("capability.")) {
					void qc.invalidateQueries();
				}
			},
			onStateChange: setWsState,
		});
		stream.start();
		return () => stream.stop();
	}, [pushEvent, qc, setWsState]);

	const paletteItems: CommandItem[] = [
		...NAV_ITEMS.map((item) => ({
			id: `nav-${item.id}`,
			label: t(locale, item.key),
			group: "Navigation",
			onSelect: () => setSection(item.id),
		})),
		{
			id: "act-theme",
			label: t(locale, "toggle_theme"),
			group: "Preferences",
			onSelect: toggleTheme,
		},
		{
			id: "act-lang",
			label: locale === "en" ? "Switch language to Español" : "Switch language to English",
			group: "Preferences",
			onSelect: toggleLocale,
		},
	];

	return (
		<div
			className="flex min-h-screen"
			style={{ background: "var(--vf-bg)", color: "var(--vf-text)" }}
		>
			<aside
				className="flex w-60 shrink-0 flex-col justify-between p-3"
				style={{ background: "var(--vf-surface)", borderRight: "1px solid var(--vf-border)" }}
			>
				<div>
					<div className="mb-5 px-2">
						<div className="text-base font-bold tracking-tight">{t(locale, "brand")}</div>
						<div className="text-xs" style={{ color: "var(--vf-text-muted)" }}>
							{t(locale, "subtitle")}
						</div>
					</div>
					<nav className="flex flex-col gap-1">
						{NAV_ITEMS.map((item) => {
							const Icon = item.icon;
							const active = section === item.id;
							return (
								<button
									key={item.id}
									type="button"
									onClick={() => setSection(item.id)}
									className="flex cursor-pointer items-center gap-2.5 rounded px-2.5 py-2 text-left text-xs font-medium"
									style={{
										background: active ? "var(--vf-surface-elevated)" : "transparent",
										color: active ? "var(--vf-accent)" : "var(--vf-text)",
										border: active ? "1px solid var(--vf-border)" : "1px solid transparent",
									}}
								>
									<Icon size={15} />
									<span>{t(locale, item.key)}</span>
								</button>
							);
						})}
					</nav>
				</div>

				<div
					className="flex flex-col gap-2 pt-3"
					style={{ borderTop: "1px solid var(--vf-border)" }}
				>
					<div className="flex items-center justify-between px-1">
						<StatusBadge status={wsState === "open" ? "succeeded" : "interrupted"} />
						<button
							type="button"
							onClick={() => setPaletteOpen(true)}
							className="vf-mono cursor-pointer rounded px-2 py-0.5 text-xs"
							style={{ border: "1px solid var(--vf-border)", color: "var(--vf-text-muted)" }}
						>
							Ctrl+K
						</button>
					</div>
					<div className="flex gap-1.5">
						<ActionButton onClick={toggleTheme}>{t(locale, "toggle_theme")}</ActionButton>
						<ActionButton onClick={toggleLocale}>{t(locale, "toggle_lang")}</ActionButton>
					</div>
				</div>
			</aside>

			<main className="flex min-w-0 flex-1 flex-col">
				{approvals.length > 0 && (
					<div
						className="flex items-center justify-between px-5 py-2.5 text-xs font-medium"
						style={{
							background: "rgba(245,158,11,0.16)",
							borderBottom: "1px solid var(--vf-approval)",
						}}
					>
						<span>
							{approvals.length} — {t(locale, "pending_banner")}
						</span>
						<ActionButton variant="amber" onClick={() => setSection("overview")}>
							{t(locale, "review_now")}
						</ActionButton>
					</div>
				)}
				<div className="min-w-0 flex-1 p-5">
					{section === "overview" && <OverviewView />}
					{section === "projects" && <ProjectsView />}
					{section === "tasks" && <TasksMonitorView />}
					{section === "workflows" && <WorkflowsView />}
					{section === "agents" && <AgentsView />}
					{section === "capabilities" && <CapabilityHubView />}
					{section === "settings" && <SettingsAuditView />}
				</div>
			</main>

			<CommandPalette
				open={paletteOpen}
				onClose={() => setPaletteOpen(false)}
				items={paletteItems}
				placeholder={t(locale, "search_palette")}
			/>
		</div>
	);
}
