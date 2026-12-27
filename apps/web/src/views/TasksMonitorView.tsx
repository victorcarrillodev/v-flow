import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
	ActionButton,
	AgentAdapterIcon,
	EmptyState,
	ErrorAlert,
	IconWell,
	PageHeader,
	Panel,
	Skeleton,
	StatusBadge,
	t,
	toast,
	tStatus,
} from "@vflow/ui";
import {
	Activity,
	BadgeCheck,
	Coins,
	Cpu,
	GitMerge,
	Play,
	Plus,
	Sparkles,
	XCircle,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { RunDetailsPanels } from "../components/RunDetailsPanels.js";
import { CreateTaskModal, IntegrateRunModal } from "../components/TaskModals.js";
import { apiClient, detectRuntimeActor, useAppStore } from "../store/appStore.js";

export function TasksMonitorView() {
	const qc = useQueryClient();
	const {
		locale,
		selectedProjectId,
		selectedRunId,
		setSelectedRunId,
		liveEvents,
		openApprovalDrawer,
	} = useAppStore();
	const [logTab, setLogTab] = useState<"timeline" | "ansi">("timeline");
	const [eventFilter, setEventFilter] = useState("");
	const [createOpen, setCreateOpen] = useState(false);
	const [createProjectId, setCreateProjectId] = useState("");
	const [taskTitle, setTaskTitle] = useState("");
	const [taskPrompt, setTaskPrompt] = useState("");
	const [taskAgent, setTaskAgent] = useState("mock");

	const [integrateOpen, setIntegrateOpen] = useState(false);
	const [integrateMode, setIntegrateMode] = useState<
		"merge" | "cherry_pick" | "patch" | "pr_branch"
	>("merge");
	const [integrateApprovalId, setIntegrateApprovalId] = useState("");
	const [integrateTarget, setIntegrateTarget] = useState("");
	const [verifiedRunIds, setVerifiedRunIds] = useState<Record<string, boolean>>({});

	const projectsQ = useQuery({ queryKey: ["projects"], queryFn: () => apiClient.listProjects() });
	const agentsQ = useQuery({ queryKey: ["agents"], queryFn: () => apiClient.listAgents() });
	const tasksQ = useQuery({
		queryKey: ["tasks", selectedProjectId],
		queryFn: () => apiClient.listTasks({ projectId: selectedProjectId || undefined }),
	});
	const runsQ = useQuery({
		queryKey: ["runs"],
		queryFn: () => apiClient.listRuns(),
	});
	const approvalsQ = useQuery({
		queryKey: ["approvals", "approved"],
		queryFn: () => apiClient.listApprovals("approved"),
	});

	const projects = projectsQ.data ?? [];
	const effectiveCreateProjectId = createProjectId || selectedProjectId || projects[0]?.id || "";
	const tasks = tasksQ.data ?? [];
	const allRuns = runsQ.data ?? [];
	const runs = selectedProjectId
		? allRuns.filter((r) => r.project_id === selectedProjectId)
		: allRuns;
	const activeRun = runs.find((r) => r.id === selectedRunId) ?? runs[0];
	const activeRunId = activeRun?.id ?? "";
	const approvedGates = useMemo(
		() =>
			(approvalsQ.data ?? []).filter(
				(a) => a.gate_type === "integration" && (!activeRunId || a.run_id === activeRunId),
			),
		[approvalsQ.data, activeRunId],
	);

	useEffect(() => {
		if (approvedGates.length > 0 && !approvedGates.some((g) => g.id === integrateApprovalId)) {
			setIntegrateApprovalId(approvedGates[0]?.id ?? "");
		} else if (approvedGates.length === 0) {
			setIntegrateApprovalId("");
		}
	}, [approvedGates, integrateApprovalId]);

	const diffQ = useQuery({
		queryKey: ["run-diff", activeRunId],
		queryFn: () => apiClient.getRunDiff(activeRunId),
		enabled: activeRunId !== "" && Boolean(activeRun?.workspace_id),
		retry: false,
	});
	const reportQ = useQuery({
		queryKey: ["run-report", activeRunId],
		queryFn: () => apiClient.getRunReport(activeRunId),
		enabled:
			activeRunId !== "" &&
			(activeRun?.status === "succeeded" ||
				activeRun?.status === "failed" ||
				activeRun?.status === "verifying" ||
				Boolean(verifiedRunIds[activeRunId])),
		retry: false,
	});

	const createTaskMutation = useMutation({
		mutationFn: () =>
			apiClient.createTask({
				project_id: effectiveCreateProjectId,
				title: taskTitle.trim(),
				prompt: taskPrompt.trim() || undefined,
				assigned_agent_id: taskAgent,
			}),
		onSuccess: () => {
			setCreateOpen(false);
			setTaskTitle("");
			setTaskPrompt("");
			toast.success("Task created");
			void qc.invalidateQueries({ queryKey: ["tasks"] });
		},
		onError: (err) => toast.error(err instanceof Error ? err.message : "Create task failed"),
	});

	const runTaskMutation = useMutation({
		mutationFn: ({ id, agentId }: { id: string; agentId?: string }) =>
			apiClient.runTask(id, { agent_id: agentId || "mock" }),
		onSuccess: (run) => {
			setSelectedRunId(run.id);
			toast.success(`Run ${run.id.slice(0, 8)} started`);
			void qc.invalidateQueries({ queryKey: ["runs"] });
			void qc.invalidateQueries({ queryKey: ["tasks"] });
			void qc.invalidateQueries({ queryKey: ["approvals"] });
		},
		onError: (err) => toast.error(err instanceof Error ? err.message : "Run task failed"),
	});

	const verifyMutation = useMutation({
		mutationFn: (runId: string) => apiClient.verifyRun(runId),
		onSuccess: (rep, runId) => {
			setVerifiedRunIds((prev) => ({ ...prev, [runId]: true }));
			toast.success(`Verification ${rep.status}: ${rep.summary}`);
			void qc.invalidateQueries({ queryKey: ["run-report", runId] });
			void qc.invalidateQueries({ queryKey: ["runs"] });
		},
		onError: (err) => toast.error(err instanceof Error ? err.message : "Verify failed"),
	});

	const cancelRunMutation = useMutation({
		mutationFn: (runId: string) => apiClient.cancelRun(runId),
		onSuccess: () => {
			toast.info("Run cancelled");
			void qc.invalidateQueries({ queryKey: ["runs"] });
		},
		onError: (err) => toast.error(err instanceof Error ? err.message : "Cancel failed"),
	});

	const planMutation = useMutation({
		mutationFn: ({ taskId, agentId }: { taskId: string; agentId?: string }) =>
			apiClient.planTask(taskId, { agent_id: agentId || "mock" }),
		onSuccess: () => {
			toast.success("Plan draft generated and pending approval");
			void qc.invalidateQueries({ queryKey: ["approvals"] });
		},
		onError: (err) => toast.error(err instanceof Error ? err.message : "Plan failed"),
	});

	const requestIntegrationMutation = useMutation({
		mutationFn: (runId: string) =>
			apiClient.requestRunIntegration(runId, {
				mode: integrateMode,
				target_branch: integrateTarget.trim() || undefined,
				actor: detectRuntimeActor(),
			}),
		onSuccess: (app) => {
			toast.info("Integration approval requested");
			void qc.invalidateQueries({ queryKey: ["approvals"] });
			setIntegrateOpen(false);
			openApprovalDrawer(app.id);
		},
		onError: (err) =>
			toast.error(err instanceof Error ? err.message : "Request integration failed"),
	});

	const integrateMutation = useMutation({
		mutationFn: (runId: string) =>
			apiClient.integrateRun(runId, {
				approval_id: integrateApprovalId.trim(),
				mode: integrateMode,
				target_branch: integrateTarget.trim() || undefined,
			}),
		onSuccess: (res) => {
			setIntegrateOpen(false);
			toast.success(`Integrated (${res.mode}): ${res.detail}`);
			void qc.invalidateQueries({ queryKey: ["runs"] });
		},
		onError: (err) => toast.error(err instanceof Error ? err.message : "Integrate failed"),
	});

	const filteredEvents = useMemo(() => {
		const chronological = [...liveEvents].reverse();
		return chronological.filter((e) => {
			if (activeRunId && e.run_id !== activeRunId) return false;
			if (eventFilter.trim()) {
				return `${e.type} ${e.actor} ${e.payload?.message ?? ""}`
					.toLowerCase()
					.includes(eventFilter.toLowerCase());
			}
			return true;
		});
	}, [liveEvents, activeRunId, eventFilter]);

	return (
		<div className="flex flex-col gap-4">
			<PageHeader
				icon={<Activity size={18} />}
				tone="running"
				title={t(locale, "nav_tasks")}
				subtitle={t(locale, "tasks_subtitle")}
				actions={
					<>
						<ActionButton
							variant="primary"
							size="sm"
							icon={<Plus size={14} aria-hidden="true" />}
							disabled={projects.length === 0}
							onClick={() => setCreateOpen(true)}
						>
							<span>{t(locale, "create_task")}</span>
						</ActionButton>
						{activeRun && (
							<>
								<ActionButton
									size="sm"
									icon={<BadgeCheck size={13} aria-hidden="true" />}
									disabled={!activeRun.workspace_id}
									loading={verifyMutation.isPending}
									onClick={() => activeRunId && verifyMutation.mutate(activeRunId)}
								>
									{t(locale, "verify")}
								</ActionButton>
								<ActionButton
									size="sm"
									icon={<GitMerge size={13} aria-hidden="true" />}
									disabled={!activeRun.workspace_id}
									onClick={() => setIntegrateOpen(true)}
								>
									{t(locale, "integrate")}
								</ActionButton>
								<ActionButton
									variant="danger"
									size="sm"
									icon={<XCircle size={13} aria-hidden="true" />}
									disabled={
										activeRun.status === "succeeded" ||
										activeRun.status === "failed" ||
										activeRun.status === "cancelled"
									}
									loading={cancelRunMutation.isPending}
									onClick={() => activeRunId && cancelRunMutation.mutate(activeRunId)}
								>
									{t(locale, "cancel")}
								</ActionButton>
							</>
						)}
					</>
				}
			/>

			{(tasksQ.error || runsQ.error) && (
				<ErrorAlert
					message={(tasksQ.error ?? runsQ.error)?.message ?? "Failed to load tasks"}
					onRetry={() => {
						void tasksQ.refetch();
						void runsQ.refetch();
					}}
					retryLabel={t(locale, "retry")}
				/>
			)}

			<div className="grid grid-cols-1 gap-4 lg:grid-cols-[320px_1fr]">
				<Panel
					title="Tasks & Runs"
					icon={<Activity size={14} />}
					tone="running"
					count={runs.length + tasks.length}
				>
					{tasksQ.isLoading || runsQ.isLoading ? (
						<Skeleton className="h-32 w-full" />
					) : tasks.length === 0 && runs.length === 0 ? (
						<EmptyState
							icon={<Activity size={20} />}
							title={t(locale, "empty")}
							description={t(locale, "no_tasks_hint")}
						/>
					) : (
						<ul className="flex max-h-[600px] flex-col gap-2 overflow-auto">
							{runs.map((r) => {
								const selected = r.id === activeRunId;
								return (
									<li key={r.id}>
										<button
											type="button"
											onClick={() => setSelectedRunId(r.id)}
											className="vf-card vf-card-interactive flex w-full cursor-pointer flex-col gap-1.5 p-3 text-left text-sm"
											style={{
												borderColor: selected ? "var(--vf-accent)" : undefined,
												boxShadow: selected ? "0 0 0 1px var(--vf-accent-glow)" : undefined,
											}}
										>
											<div className="flex items-center justify-between gap-2">
												<span className="vf-mono flex min-w-0 items-center gap-1.5 font-medium">
													<IconWell tone="accent" size="xs">
														<AgentAdapterIcon adapterType={r.agent_id} size={11} />
													</IconWell>
													<span className="truncate">
														{r.id.slice(0, 8)} ({r.agent_id})
													</span>
												</span>
												<StatusBadge status={r.status} label={tStatus(locale, r.status)} />
											</div>
											<div
												className="vf-mono vf-tabular flex flex-wrap gap-3 text-[13px]"
												style={{ color: "var(--vf-text-muted)" }}
											>
												<span>#{r.attempt}</span>
												{r.total_tokens !== undefined && (
													<span className="inline-flex items-center gap-1">
														<Cpu size={11} aria-hidden="true" />
														{r.total_tokens} tok
													</span>
												)}
												{r.estimated_cost_usd !== undefined && (
													<span className="inline-flex items-center gap-1">
														<Coins size={11} aria-hidden="true" />${r.estimated_cost_usd.toFixed(4)}
													</span>
												)}
											</div>
											{r.error_msg && (
												<div
													className="truncate text-[13px]"
													style={{ color: "var(--vf-failed-fg)" }}
												>
													{r.error_msg}
												</div>
											)}
										</button>
									</li>
								);
							})}
							{tasks.map((task) => (
								<li key={task.id} className="vf-card flex flex-col gap-2 p-3 text-sm">
									<div className="flex items-center justify-between gap-2">
										<span className="truncate font-medium">{task.title}</span>
										<StatusBadge status={task.status} label={tStatus(locale, task.status)} />
									</div>
									<div className="flex flex-wrap gap-1.5">
										<ActionButton
											size="sm"
											variant="primary"
											icon={<Play size={12} aria-hidden="true" />}
											loading={
												runTaskMutation.isPending && runTaskMutation.variables?.id === task.id
											}
											onClick={() =>
												runTaskMutation.mutate({
													id: task.id,
													agentId: task.assigned_agent_id,
												})
											}
										>
											{t(locale, "run")}
										</ActionButton>
										<ActionButton
											size="sm"
											icon={<Sparkles size={12} aria-hidden="true" />}
											loading={planMutation.isPending && planMutation.variables?.taskId === task.id}
											onClick={() =>
												planMutation.mutate({
													taskId: task.id,
													agentId: task.assigned_agent_id,
												})
											}
										>
											{t(locale, "plan_with_agent")}
										</ActionButton>
									</div>
								</li>
							))}
						</ul>
					)}
				</Panel>

				<RunDetailsPanels
					locale={locale}
					logTab={logTab}
					onLogTabChange={setLogTab}
					eventFilter={eventFilter}
					onEventFilterChange={setEventFilter}
					filteredEvents={filteredEvents}
					diff={diffQ.data}
					report={reportQ.data}
				/>
			</div>

			<CreateTaskModal
				open={createOpen}
				onOpenChange={setCreateOpen}
				locale={locale}
				projects={projects}
				projectId={effectiveCreateProjectId}
				onProjectChange={setCreateProjectId}
				agents={agentsQ.data ?? []}
				title={taskTitle}
				onTitleChange={setTaskTitle}
				agentId={taskAgent}
				onAgentChange={setTaskAgent}
				prompt={taskPrompt}
				onPromptChange={setTaskPrompt}
				loading={createTaskMutation.isPending}
				onSubmit={() => createTaskMutation.mutate()}
			/>

			<IntegrateRunModal
				open={integrateOpen}
				onOpenChange={setIntegrateOpen}
				locale={locale}
				mode={integrateMode}
				onModeChange={setIntegrateMode}
				approvedGates={approvedGates}
				approvalId={integrateApprovalId}
				onApprovalIdChange={setIntegrateApprovalId}
				targetBranch={integrateTarget}
				onTargetBranchChange={setIntegrateTarget}
				requestingApproval={requestIntegrationMutation.isPending}
				onRequestApproval={() => activeRunId && requestIntegrationMutation.mutate(activeRunId)}
				integrating={integrateMutation.isPending}
				onIntegrate={() => activeRunId && integrateMutation.mutate(activeRunId)}
			/>
		</div>
	);
}
