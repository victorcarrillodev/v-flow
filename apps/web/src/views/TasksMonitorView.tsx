import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
	ActionButton,
	AnsiLogConsole,
	DiffViewer,
	EmptyState,
	ErrorAlert,
	FieldLabel,
	ModalDialog,
	Panel,
	Skeleton,
	StatusBadge,
	TextArea,
	TextInput,
	t,
	toast,
	tStatus,
} from "@vflow/ui";
import { Activity, Plus } from "lucide-react";
import { useMemo, useState } from "react";
import { apiClient, useAppStore } from "../store/appStore.js";

export function TasksMonitorView() {
	const qc = useQueryClient();
	const { locale, selectedProjectId, selectedRunId, setSelectedRunId, liveEvents } = useAppStore();
	const [logTab, setLogTab] = useState<"timeline" | "ansi">("timeline");
	const [eventFilter, setEventFilter] = useState("");
	const [createOpen, setCreateOpen] = useState(false);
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

	const tasks = tasksQ.data ?? [];
	const runs = runsQ.data ?? [];
	const activeRun = runs.find((r) => r.id === selectedRunId) ?? runs[0];
	const activeRunId = activeRun?.id ?? "";

	const diffQ = useQuery({
		queryKey: ["run-diff", activeRunId],
		queryFn: () => apiClient.getRunDiff(activeRunId),
		enabled: activeRunId !== "" && Boolean(activeRun?.diff_artifact_sha),
		retry: false,
	});
	const reportQ = useQuery({
		queryKey: ["run-report", activeRunId],
		queryFn: () => apiClient.getRunReport(activeRunId),
		enabled:
			activeRunId !== "" &&
			(activeRun?.status === "succeeded" || Boolean(verifiedRunIds[activeRunId])),
		retry: false,
	});

	const createTaskMutation = useMutation({
		mutationFn: () =>
			apiClient.createTask({
				project_id: selectedProjectId,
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

	const verifyMutation = useMutation({
		mutationFn: () => apiClient.verifyRun(activeRunId),
		onSuccess: (rep) => {
			setVerifiedRunIds((prev) => ({ ...prev, [activeRunId]: true }));
			toast.success(`Verification ${rep.status}: ${rep.summary}`);
			void qc.invalidateQueries({ queryKey: ["run-report", activeRunId] });
			void qc.invalidateQueries({ queryKey: ["runs"] });
		},
		onError: (err) => toast.error(err instanceof Error ? err.message : "Verify failed"),
	});

	const cancelRunMutation = useMutation({
		mutationFn: () => apiClient.cancelRun(activeRunId),
		onSuccess: () => {
			toast.info("Run cancelled");
			void qc.invalidateQueries({ queryKey: ["runs"] });
		},
		onError: (err) => toast.error(err instanceof Error ? err.message : "Cancel failed"),
	});

	const planMutation = useMutation({
		mutationFn: (taskId: string) => apiClient.planTask(taskId, { agent_id: "mock" }),
		onSuccess: () => {
			toast.success("Plan draft generated and pending approval");
			void qc.invalidateQueries({ queryKey: ["approvals"] });
		},
		onError: (err) => toast.error(err instanceof Error ? err.message : "Plan failed"),
	});

	const integrateMutation = useMutation({
		mutationFn: () =>
			apiClient.integrateRun(activeRunId, {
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

	// Chronological order (oldest -> newest) for console & timeline readability.
	const filteredEvents = useMemo(() => {
		const chronological = [...liveEvents].reverse();
		return chronological.filter((e) => {
			if (activeRunId && e.run_id && e.run_id !== activeRunId) return false;
			if (eventFilter.trim()) {
				return `${e.type} ${e.actor} ${e.payload?.message ?? ""}`
					.toLowerCase()
					.includes(eventFilter.toLowerCase());
			}
			return true;
		});
	}, [liveEvents, activeRunId, eventFilter]);

	const consoleLines = filteredEvents.map(
		(e) => `[#${e.seq}] ${e.type}: ${e.payload?.message ?? e.actor}`,
	);

	return (
		<div className="flex flex-col gap-4">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<h1 className="text-lg font-semibold tracking-tight">{t(locale, "nav_tasks")}</h1>
				<div className="flex flex-wrap gap-1.5">
					<ActionButton
						variant="primary"
						disabled={!selectedProjectId}
						onClick={() => setCreateOpen(true)}
					>
						<Plus size={14} aria-hidden="true" />
						<span>{t(locale, "create_task")}</span>
					</ActionButton>
					{activeRun && (
						<>
							<ActionButton
								loading={verifyMutation.isPending}
								onClick={() => verifyMutation.mutate()}
							>
								{t(locale, "verify")}
							</ActionButton>
							<ActionButton onClick={() => setIntegrateOpen(true)}>
								{t(locale, "integrate")}
							</ActionButton>
							<ActionButton
								variant="danger"
								loading={cancelRunMutation.isPending}
								onClick={() => cancelRunMutation.mutate()}
							>
								{t(locale, "cancel")}
							</ActionButton>
						</>
					)}
				</div>
			</div>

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
				<Panel title="Tasks & Runs">
					{tasksQ.isLoading || runsQ.isLoading ? (
						<Skeleton className="h-32 w-full" />
					) : tasks.length === 0 && runs.length === 0 ? (
						<EmptyState
							icon={<Activity size={24} />}
							title={t(locale, "empty")}
							description={t(locale, "no_tasks_hint")}
						/>
					) : (
						<ul className="flex max-h-[600px] flex-col gap-2 overflow-auto">
							{runs.map((r) => (
								<li key={r.id}>
									<button
										type="button"
										onClick={() => setSelectedRunId(r.id)}
										className="flex w-full cursor-pointer flex-col gap-1 rounded-md p-2 text-left text-xs"
										style={{
											background: "var(--vf-surface-elevated)",
											border: `1px solid ${r.id === activeRunId ? "var(--vf-accent)" : "var(--vf-border)"}`,
										}}
									>
										<div className="flex items-center justify-between gap-2">
											<span className="vf-mono truncate font-medium">
												{r.id.slice(0, 8)} ({r.agent_id})
											</span>
											<StatusBadge status={r.status} label={tStatus(locale, r.status)} />
										</div>
										<div
											className="vf-mono vf-tabular flex gap-3 text-[11px]"
											style={{ color: "var(--vf-text-muted)" }}
										>
											<span>#{r.attempt}</span>
											{r.total_tokens !== undefined && <span>{r.total_tokens} tok</span>}
											{r.estimated_cost_usd !== undefined && (
												<span>${r.estimated_cost_usd.toFixed(4)}</span>
											)}
										</div>
										{r.error_msg && (
											<div className="truncate text-[11px]" style={{ color: "var(--vf-failed)" }}>
												{r.error_msg}
											</div>
										)}
									</button>
								</li>
							))}
							{tasks.map((task) => (
								<li
									key={task.id}
									className="flex flex-col gap-1.5 rounded-md p-2 text-xs"
									style={{
										background: "var(--vf-surface-elevated)",
										border: "1px solid var(--vf-border)",
									}}
								>
									<div className="flex items-center justify-between gap-2">
										<span className="truncate font-medium">{task.title}</span>
										<StatusBadge status={task.status} label={tStatus(locale, task.status)} />
									</div>
									<div>
										<ActionButton
											loading={planMutation.isPending && planMutation.variables === task.id}
											onClick={() => planMutation.mutate(task.id)}
										>
											{t(locale, "plan_with_agent")}
										</ActionButton>
									</div>
								</li>
							))}
						</ul>
					)}
				</Panel>

				<div className="flex min-w-0 flex-col gap-4">
					<Panel
						title={logTab === "timeline" ? t(locale, "timeline") : t(locale, "raw_console")}
						actions={
							<div className="flex flex-wrap items-center gap-1.5">
								<TextInput
									aria-label="Filter events"
									value={eventFilter}
									onChange={(e) => setEventFilter(e.target.value)}
									placeholder="filter events..."
									className="w-36"
								/>
								<ActionButton
									variant={logTab === "timeline" ? "primary" : "default"}
									onClick={() => setLogTab("timeline")}
								>
									{t(locale, "timeline")}
								</ActionButton>
								<ActionButton
									variant={logTab === "ansi" ? "primary" : "default"}
									onClick={() => setLogTab("ansi")}
								>
									{t(locale, "raw_console")}
								</ActionButton>
							</div>
						}
					>
						{logTab === "timeline" ? (
							filteredEvents.length === 0 ? (
								<EmptyState title={t(locale, "waiting_output")} />
							) : (
								<ul className="vf-mono flex max-h-64 flex-col gap-1 overflow-auto text-xs">
									{filteredEvents.map((evt) => (
										<li
											key={evt.id}
											className="flex flex-wrap items-center justify-between gap-2 rounded px-2 py-1"
											style={{ background: "var(--vf-surface-elevated)" }}
										>
											<span className="vf-tabular">
												#{evt.seq} <strong style={{ color: "var(--vf-accent)" }}>{evt.type}</strong>{" "}
												{evt.payload?.message ?? ""}
											</span>
											<span className="text-[11px]" style={{ color: "var(--vf-text-muted)" }}>
												{evt.actor}
											</span>
										</li>
									))}
								</ul>
							)
						) : (
							<AnsiLogConsole lines={consoleLines} waitingLabel={t(locale, "waiting_output")} />
						)}
					</Panel>

					<Panel title={t(locale, "diff_viewer")}>
						<DiffViewer
							patch={diffQ.data?.patch ?? ""}
							files={diffQ.data?.files ?? []}
							unifiedLabel={t(locale, "unified")}
							sideBySideLabel={t(locale, "side_by_side")}
							emptyLabel={t(locale, "no_diff")}
							noFilesLabel={t(locale, "no_files")}
						/>
					</Panel>

					<Panel title={t(locale, "verification_report")}>
						{!reportQ.data ? (
							<EmptyState title={t(locale, "no_report_yet")} />
						) : (
							<div className="flex flex-col gap-2 text-xs">
								<div className="flex items-center gap-2">
									<StatusBadge
										status={reportQ.data.status}
										label={tStatus(locale, reportQ.data.status)}
									/>
									<span>{reportQ.data.summary}</span>
								</div>
								{reportQ.data.checks.map((ch) => (
									<div
										key={`${ch.level}-${ch.name}`}
										className="vf-mono flex flex-col gap-1 rounded px-2.5 py-2"
										style={{ background: "var(--vf-surface-elevated)" }}
									>
										<div className="flex items-center justify-between gap-2">
											<span>
												[{ch.level}] {ch.name} — {ch.command}
											</span>
											<div className="flex items-center gap-2">
												<span className="vf-tabular" style={{ color: "var(--vf-text-muted)" }}>
													exit={ch.exit_code} · {ch.duration_ms}ms
												</span>
												<StatusBadge
													status={ch.passed ? "passed" : "failed"}
													label={tStatus(locale, ch.passed ? "passed" : "failed")}
												/>
											</div>
										</div>
										{ch.log_summary && (
											<div
												className="truncate text-[11px]"
												style={{ color: "var(--vf-text-muted)" }}
											>
												{ch.log_summary}
											</div>
										)}
									</div>
								))}
							</div>
						)}
					</Panel>
				</div>
			</div>

			<ModalDialog open={createOpen} onOpenChange={setCreateOpen} title={t(locale, "create_task")}>
				<div className="flex flex-col gap-3">
					<div className="flex flex-col gap-1">
						<FieldLabel htmlFor="task-title">Title</FieldLabel>
						<TextInput
							id="task-title"
							value={taskTitle}
							onChange={(e) => setTaskTitle(e.target.value)}
							placeholder="Implement feature..."
						/>
					</div>
					<div className="flex flex-col gap-1">
						<FieldLabel htmlFor="task-agent">Agent</FieldLabel>
						<TextInput
							id="task-agent"
							value={taskAgent}
							onChange={(e) => setTaskAgent(e.target.value)}
							className="vf-mono"
						/>
					</div>
					<div className="flex flex-col gap-1">
						<FieldLabel htmlFor="task-prompt">Prompt</FieldLabel>
						<TextArea
							id="task-prompt"
							rows={4}
							value={taskPrompt}
							onChange={(e) => setTaskPrompt(e.target.value)}
						/>
					</div>
					<div className="flex justify-end gap-2 pt-2">
						<ActionButton onClick={() => setCreateOpen(false)}>{t(locale, "cancel")}</ActionButton>
						<ActionButton
							variant="primary"
							loading={createTaskMutation.isPending}
							disabled={!taskTitle.trim()}
							onClick={() => createTaskMutation.mutate()}
						>
							{t(locale, "create")}
						</ActionButton>
					</div>
				</div>
			</ModalDialog>

			<ModalDialog
				open={integrateOpen}
				onOpenChange={setIntegrateOpen}
				title={t(locale, "integrate")}
			>
				<div className="flex flex-col gap-3 text-xs">
					<div className="flex flex-col gap-1">
						<FieldLabel htmlFor="int-mode">Mode</FieldLabel>
						<select
							id="int-mode"
							value={integrateMode}
							onChange={(e) =>
								setIntegrateMode(e.target.value as "merge" | "cherry_pick" | "patch" | "pr_branch")
							}
							className="vf-mono rounded-md px-2 py-1.5"
							style={{
								background: "var(--vf-surface-elevated)",
								border: "1px solid var(--vf-border)",
								color: "var(--vf-text)",
							}}
						>
							<option value="merge">merge</option>
							<option value="cherry_pick">cherry_pick</option>
							<option value="patch">patch</option>
							<option value="pr_branch">pr_branch</option>
						</select>
					</div>
					<div className="flex flex-col gap-1">
						<FieldLabel htmlFor="int-approval">Approved integration gate ID</FieldLabel>
						<TextInput
							id="int-approval"
							value={integrateApprovalId}
							onChange={(e) => setIntegrateApprovalId(e.target.value)}
							placeholder={(approvalsQ.data ?? [])[0]?.id ?? "approval-id"}
							className="vf-mono"
						/>
					</div>
					<div className="flex flex-col gap-1">
						<FieldLabel htmlFor="int-target">Target branch (optional)</FieldLabel>
						<TextInput
							id="int-target"
							value={integrateTarget}
							onChange={(e) => setIntegrateTarget(e.target.value)}
							placeholder="main"
							className="vf-mono"
						/>
					</div>
					<div className="flex justify-end gap-2 pt-2">
						<ActionButton onClick={() => setIntegrateOpen(false)}>
							{t(locale, "cancel")}
						</ActionButton>
						<ActionButton
							variant="primary"
							disabled={!integrateApprovalId.trim()}
							loading={integrateMutation.isPending}
							onClick={() => integrateMutation.mutate()}
						>
							{t(locale, "integrate")}
						</ActionButton>
					</div>
				</div>
			</ModalDialog>
		</div>
	);
}
