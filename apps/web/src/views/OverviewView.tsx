import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
	ActionButton,
	AgentAdapterIcon,
	EmptyState,
	ErrorAlert,
	IconWell,
	PageHeader,
	Panel,
	type SemanticTone,
	Skeleton,
	StatCard,
	StatusBadge,
	t,
	toast,
	tStatus,
} from "@vflow/ui";
import {
	Activity,
	Bot,
	Cpu,
	FolderGit2,
	LayoutDashboard,
	PlayCircle,
	Radio,
	ShieldAlert,
} from "lucide-react";
import { apiClient, useAppStore } from "../store/appStore.js";

function eventTone(eventType: string): SemanticTone {
	if (eventType.startsWith("approval.")) return "approval";
	if (eventType.startsWith("verification.")) return "verifying";
	if (eventType.includes("failed") || eventType.includes("quarantined")) return "failed";
	if (
		eventType.includes("completed") ||
		eventType.includes("succeeded") ||
		eventType.includes("trust")
	) {
		return "succeeded";
	}
	return "accent";
}

export function OverviewView() {
	const qc = useQueryClient();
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

	const resumeExecMutation = useMutation({
		mutationFn: (id: string) => apiClient.resumeExecution(id),
		onSuccess: () => {
			toast.success("Execution resumed");
			void qc.invalidateQueries({ queryKey: ["executions"] });
		},
		onError: (err) => toast.error(err instanceof Error ? err.message : "Resume failed"),
	});
	const cancelExecMutation = useMutation({
		mutationFn: (id: string) => apiClient.cancelExecution(id),
		onSuccess: () => {
			toast.info("Execution cancelled");
			void qc.invalidateQueries({ queryKey: ["executions"] });
		},
		onError: (err) => toast.error(err instanceof Error ? err.message : "Cancel failed"),
	});

	const projects = projectsQ.data ?? [];
	const tasks = tasksQ.data ?? [];
	const executions = executionsQ.data ?? [];
	const agents = agentsQ.data ?? [];
	const approvals = approvalsQ.data ?? [];
	const activeExecs = executions.filter((e) => e.status === "running" || e.status === "paused");
	const healthyAgents = agents.filter((a) => a.available && a.healthy).length;

	const anyError =
		projectsQ.error || tasksQ.error || executionsQ.error || agentsQ.error || approvalsQ.error;

	return (
		<div className="flex flex-col gap-4">
			<PageHeader
				icon={<LayoutDashboard size={18} />}
				tone="accent"
				title={t(locale, "nav_overview")}
				subtitle={t(locale, "overview_subtitle")}
			/>

			{anyError && (
				<ErrorAlert
					message={anyError instanceof Error ? anyError.message : "Failed to load overview"}
					onRetry={() => {
						void projectsQ.refetch();
						void tasksQ.refetch();
						void executionsQ.refetch();
						void agentsQ.refetch();
						void approvalsQ.refetch();
					}}
					retryLabel={t(locale, "retry")}
				/>
			)}

			<div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
				<StatCard
					label={t(locale, "kpi_projects")}
					value={projects.length}
					hint={t(locale, "kpi_hint_projects")}
					icon={<FolderGit2 size={15} />}
					tone="accent"
					loading={projectsQ.isLoading}
					onClick={() => setSection("projects")}
				/>
				<StatCard
					label={t(locale, "kpi_tasks")}
					value={tasks.length}
					hint={t(locale, "kpi_hint_tasks")}
					icon={<Activity size={15} />}
					tone="running"
					loading={tasksQ.isLoading}
					onClick={() => setSection("tasks")}
				/>
				<StatCard
					label={t(locale, "kpi_agents")}
					value={healthyAgents}
					hint={t(locale, "kpi_hint_agents")}
					icon={<Bot size={15} />}
					tone="succeeded"
					loading={agentsQ.isLoading}
					onClick={() => setSection("agents")}
				/>
				<StatCard
					label={t(locale, "kpi_approvals")}
					value={approvals.length}
					hint={
						approvals.length > 0
							? t(locale, "kpi_hint_approvals_pending")
							: t(locale, "kpi_hint_approvals_ok")
					}
					icon={<ShieldAlert size={15} />}
					tone={approvals.length > 0 ? "approval" : "neutral"}
					highlight={approvals.length > 0}
					loading={approvalsQ.isLoading}
					onClick={() => openApprovalDrawer(approvals[0]?.id ?? null)}
				/>
			</div>

			<div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
				<Panel
					title={t(locale, "pending_approvals_title")}
					icon={<ShieldAlert size={14} />}
					tone={approvals.length > 0 ? "approval" : "neutral"}
					count={approvals.length}
					actions={
						<ActionButton size="sm" onClick={() => setSection("capabilities")}>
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
						<EmptyState icon={<ShieldAlert size={18} />} title={t(locale, "empty")} />
					) : (
						<ul className="flex flex-col gap-2">
							{approvals.map((app) => (
								<li
									key={app.id}
									className="vf-card vf-card-interactive flex items-center justify-between gap-3 p-2.5"
								>
									<div className="min-w-0">
										<div className="flex items-center gap-2">
											<StatusBadge
												status="needs_approval"
												label={tStatus(locale, "needs_approval")}
											/>
											<span className="vf-mono text-xs font-medium">{app.gate_type}</span>
										</div>
										<div
											className="mt-1 truncate text-xs"
											style={{ color: "var(--vf-text-secondary)" }}
										>
											{app.reason}
										</div>
									</div>
									<ActionButton
										variant="amber"
										size="sm"
										onClick={() => openApprovalDrawer(app.id)}
									>
										{t(locale, "review_now")}
									</ActionButton>
								</li>
							))}
						</ul>
					)}
				</Panel>

				<Panel
					title={t(locale, "active_executions_title")}
					icon={<PlayCircle size={14} />}
					tone={activeExecs.length > 0 ? "running" : "neutral"}
					count={activeExecs.length}
					actions={
						<ActionButton size="sm" onClick={() => setSection("workflows")}>
							{t(locale, "nav_workflows")}
						</ActionButton>
					}
				>
					{executionsQ.isLoading ? (
						<Skeleton className="h-16 w-full" />
					) : activeExecs.length === 0 ? (
						<EmptyState icon={<PlayCircle size={18} />} title={t(locale, "empty")} />
					) : (
						<ul className="flex flex-col gap-2">
							{activeExecs.map((ex) => (
								<li
									key={ex.id}
									className="vf-card vf-card-interactive flex items-center justify-between gap-2 px-3 py-2 text-xs"
								>
									<span className="truncate font-medium">{ex.name}</span>
									<div className="flex shrink-0 items-center gap-1.5">
										<StatusBadge status={ex.status} label={tStatus(locale, ex.status)} />
										{ex.status === "paused" && (
											<ActionButton
												size="sm"
												variant="primary"
												loading={
													resumeExecMutation.isPending && resumeExecMutation.variables === ex.id
												}
												onClick={() => resumeExecMutation.mutate(ex.id)}
											>
												{t(locale, "run")}
											</ActionButton>
										)}
										<ActionButton
											size="sm"
											variant="danger"
											loading={
												cancelExecMutation.isPending && cancelExecMutation.variables === ex.id
											}
											onClick={() => cancelExecMutation.mutate(ex.id)}
										>
											{t(locale, "cancel")}
										</ActionButton>
									</div>
								</li>
							))}
						</ul>
					)}
				</Panel>
			</div>

			<div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
				<Panel
					title={t(locale, "agent_health_title")}
					icon={<Cpu size={14} />}
					tone="succeeded"
					count={agents.length}
				>
					{agentsQ.isLoading ? (
						<Skeleton className="h-16 w-full" />
					) : agents.length === 0 ? (
						<EmptyState
							icon={<Bot size={18} />}
							title={t(locale, "empty")}
							description={t(locale, "no_agents_hint")}
							action={
								<ActionButton size="sm" onClick={() => setSection("agents")}>
									{t(locale, "nav_agents")}
								</ActionButton>
							}
						/>
					) : (
						<ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
							{agents.map((a) => {
								const st =
									a.available && a.healthy ? "succeeded" : a.available ? "interrupted" : "blocked";
								const stLabel =
									a.available && a.healthy ? "healthy" : a.available ? "degraded" : "unavailable";
								return (
									<li
										key={a.id}
										className="vf-card flex items-center justify-between gap-2 px-3 py-2 text-xs"
									>
										<div className="flex min-w-0 items-center gap-2">
											<IconWell tone={a.available && a.healthy ? "succeeded" : "neutral"} size="xs">
												<AgentAdapterIcon adapterType={a.adapter_type} size={12} />
											</IconWell>
											<span className="truncate font-medium">{a.name}</span>
										</div>
										<StatusBadge status={st} label={stLabel} />
									</li>
								);
							})}
						</ul>
					)}
				</Panel>

				<Panel
					title={t(locale, "recent_events_title")}
					icon={<Radio size={14} />}
					tone="accent"
					count={liveEvents.length}
				>
					{liveEvents.length === 0 ? (
						<EmptyState icon={<Radio size={18} />} title={t(locale, "empty")} />
					) : (
						<ul className="vf-mono flex max-h-64 flex-col gap-1.5 overflow-auto text-xs">
							{liveEvents.slice(0, 20).map((evt) => {
								const tone = eventTone(evt.type);
								return (
									<li
										key={evt.id}
										className="vf-card flex items-center justify-between gap-2 px-2.5 py-1.5"
									>
										<span className="flex min-w-0 items-center gap-2">
											<IconWell tone={tone} size="xs">
												<Activity size={11} />
											</IconWell>
											<span className="vf-tabular truncate">
												<span style={{ color: "var(--vf-text-muted)" }}>#{evt.seq}</span> {evt.type}
											</span>
										</span>
										<span
											className="shrink-0 text-[11px]"
											style={{ color: "var(--vf-text-muted)" }}
										>
											{evt.actor}
										</span>
									</li>
								);
							})}
						</ul>
					)}
				</Panel>
			</div>
		</div>
	);
}
