import { useQuery } from "@tanstack/react-query";
import {
	ActionButton,
	EmptyState,
	ErrorAlert,
	Panel,
	Skeleton,
	StatusBadge,
	t,
	tStatus,
} from "@vflow/ui";
import { apiClient, useAppStore } from "../store/appStore.js";

export function OverviewView() {
	const { locale, liveEvents, selectedProjectId, setSection, openApprovalDrawer } = useAppStore();

	const projectsQ = useQuery({ queryKey: ["projects"], queryFn: () => apiClient.listProjects() });
	const tasksQ = useQuery({
		queryKey: ["tasks", selectedProjectId],
		queryFn: () => apiClient.listTasks({ projectId: selectedProjectId || undefined }),
	});
	const executionsQ = useQuery({
		queryKey: ["executions", selectedProjectId],
		queryFn: () => apiClient.listExecutions(selectedProjectId || undefined),
	});
	const agentsQ = useQuery({ queryKey: ["agents"], queryFn: () => apiClient.listAgents() });
	const approvalsQ = useQuery({
		queryKey: ["approvals", "pending"],
		queryFn: () => apiClient.listApprovals("pending"),
	});

	const projects = projectsQ.data ?? [];
	const tasks = tasksQ.data ?? [];
	const executions = executionsQ.data ?? [];
	const agents = agentsQ.data ?? [];
	const approvals = approvalsQ.data ?? [];
	const activeExecs = executions.filter((e) => e.status === "running" || e.status === "paused");

	const anyError = projectsQ.error || tasksQ.error || agentsQ.error || approvalsQ.error;

	return (
		<div className="flex flex-col gap-4">
			<h1 className="text-lg font-semibold tracking-tight">{t(locale, "nav_overview")}</h1>

			{anyError && (
				<ErrorAlert
					message={anyError instanceof Error ? anyError.message : "Failed to load overview"}
					onRetry={() => {
						void projectsQ.refetch();
						void tasksQ.refetch();
						void agentsQ.refetch();
						void approvalsQ.refetch();
					}}
					retryLabel={t(locale, "retry")}
				/>
			)}

			<div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
				<KpiCard
					label={t(locale, "kpi_projects")}
					value={projects.length}
					loading={projectsQ.isLoading}
					onClick={() => setSection("projects")}
				/>
				<KpiCard
					label={t(locale, "kpi_tasks")}
					value={tasks.length}
					loading={tasksQ.isLoading}
					onClick={() => setSection("tasks")}
				/>
				<KpiCard
					label={t(locale, "kpi_agents")}
					value={agents.filter((a) => a.available && a.healthy).length}
					loading={agentsQ.isLoading}
					onClick={() => setSection("agents")}
				/>
				<KpiCard
					label={t(locale, "kpi_approvals")}
					value={approvals.length}
					loading={approvalsQ.isLoading}
					highlight={approvals.length > 0}
					onClick={() => openApprovalDrawer(approvals[0]?.id ?? null)}
				/>
			</div>

			<div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
				<Panel
					title={t(locale, "pending_approvals_title")}
					actions={
						<ActionButton onClick={() => setSection("capabilities")}>
							{t(locale, "nav_capabilities")}
						</ActionButton>
					}
				>
					{approvalsQ.isLoading ? (
						<div className="flex flex-col gap-2">
							<Skeleton className="h-12 w-full" />
							<Skeleton className="h-12 w-full" />
						</div>
					) : approvals.length === 0 ? (
						<EmptyState title={t(locale, "empty")} />
					) : (
						<ul className="flex flex-col gap-2">
							{approvals.map((app) => (
								<li
									key={app.id}
									className="flex items-center justify-between gap-3 rounded-md p-2.5"
									style={{
										background: "var(--vf-surface-elevated)",
										border: "1px solid var(--vf-border)",
									}}
								>
									<div className="min-w-0">
										<div className="flex items-center gap-2">
											<StatusBadge
												status="needs_approval"
												label={tStatus(locale, "needs_approval")}
											/>
											<span className="vf-mono text-xs">{app.gate_type}</span>
										</div>
										<div className="mt-1 truncate text-xs">{app.reason}</div>
									</div>
									<ActionButton variant="amber" onClick={() => openApprovalDrawer(app.id)}>
										{t(locale, "review_now")}
									</ActionButton>
								</li>
							))}
						</ul>
					)}
				</Panel>

				<Panel
					title={t(locale, "active_executions_title")}
					actions={
						<ActionButton onClick={() => setSection("workflows")}>
							{t(locale, "nav_workflows")}
						</ActionButton>
					}
				>
					{executionsQ.isLoading ? (
						<Skeleton className="h-16 w-full" />
					) : activeExecs.length === 0 ? (
						<EmptyState title={t(locale, "empty")} />
					) : (
						<ul className="flex flex-col gap-2">
							{activeExecs.map((ex) => (
								<li
									key={ex.id}
									className="flex items-center justify-between gap-2 rounded-md px-3 py-2 text-xs"
									style={{
										background: "var(--vf-surface-elevated)",
										border: "1px solid var(--vf-border)",
									}}
								>
									<span className="truncate font-medium">{ex.name}</span>
									<StatusBadge status={ex.status} label={tStatus(locale, ex.status)} />
								</li>
							))}
						</ul>
					)}
				</Panel>
			</div>

			<div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
				<Panel title={t(locale, "agent_health_title")}>
					{agentsQ.isLoading ? (
						<Skeleton className="h-16 w-full" />
					) : agents.length === 0 ? (
						<EmptyState
							title={t(locale, "empty")}
							description={t(locale, "no_agents_hint")}
							action={
								<ActionButton onClick={() => setSection("agents")}>
									{t(locale, "nav_agents")}
								</ActionButton>
							}
						/>
					) : (
						<ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
							{agents.map((a) => {
								const st =
									a.available && a.healthy ? "succeeded" : a.available ? "interrupted" : "blocked";
								return (
									<li
										key={a.id}
										className="flex items-center justify-between gap-2 rounded-md px-3 py-2 text-xs"
										style={{
											background: "var(--vf-surface-elevated)",
											border: "1px solid var(--vf-border)",
										}}
									>
										<span className="truncate font-medium">{a.name}</span>
										<StatusBadge status={st} label={a.healthy ? "healthy" : "unhealthy"} />
									</li>
								);
							})}
						</ul>
					)}
				</Panel>

				<Panel title={t(locale, "recent_events_title")}>
					{liveEvents.length === 0 ? (
						<EmptyState title={t(locale, "empty")} />
					) : (
						<ul className="vf-mono flex max-h-64 flex-col gap-1.5 overflow-auto text-xs">
							{liveEvents.slice(0, 20).map((evt) => (
								<li
									key={evt.id}
									className="flex items-center justify-between gap-2 rounded px-2 py-1"
									style={{ background: "var(--vf-surface-elevated)" }}
								>
									<span className="vf-tabular truncate">
										#{evt.seq} {evt.type}
									</span>
									<span className="shrink-0" style={{ color: "var(--vf-text-muted)" }}>
										{evt.actor}
									</span>
								</li>
							))}
						</ul>
					)}
				</Panel>
			</div>
		</div>
	);
}

function KpiCard({
	label,
	value,
	loading,
	highlight,
	onClick,
}: {
	label: string;
	value: number;
	loading?: boolean;
	highlight?: boolean;
	onClick: () => void;
}) {
	return (
		<button
			type="button"
			onClick={onClick}
			className="cursor-pointer rounded-md p-3.5 text-left transition-colors hover:opacity-95"
			style={{
				background: "var(--vf-surface)",
				border: `1px solid ${highlight ? "var(--vf-approval)" : "var(--vf-border)"}`,
			}}
		>
			<div className="text-xs" style={{ color: "var(--vf-text-muted)" }}>
				{label}
			</div>
			{loading ? (
				<Skeleton className="mt-2 h-7 w-12" />
			) : (
				<div className="vf-tabular mt-1 text-2xl font-bold">{value}</div>
			)}
		</button>
	);
}
