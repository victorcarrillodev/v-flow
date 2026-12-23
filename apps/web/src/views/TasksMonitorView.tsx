import { useQuery } from "@tanstack/react-query";
import { ActionButton, AnsiLogConsole, DiffViewer, Panel, StatusBadge, t } from "@vflow/ui";
import { useState } from "react";
import { apiClient, useAppStore } from "../store/appStore.js";

export function TasksMonitorView() {
	const { locale, selectedRunId, setSelectedRunId, liveEvents } = useAppStore();
	const [logTab, setLogTab] = useState<"timeline" | "ansi">("timeline");

	const { data: tasks = [] } = useQuery({
		queryKey: ["tasks"],
		queryFn: () => apiClient.listTasks(),
	});
	const { data: runs = [] } = useQuery({ queryKey: ["runs"], queryFn: () => apiClient.listRuns() });
	const activeRunId = selectedRunId || runs[0]?.id || "";

	const { data: diff } = useQuery({
		queryKey: ["run-diff", activeRunId],
		queryFn: () => apiClient.getRunDiff(activeRunId),
		enabled: activeRunId !== "",
	});
	const { data: report } = useQuery({
		queryKey: ["run-report", activeRunId],
		queryFn: () => apiClient.getRunReport(activeRunId),
		enabled: activeRunId !== "",
		retry: false,
	});

	const consoleLines = liveEvents
		.filter((e) => !activeRunId || !e.run_id || e.run_id === activeRunId)
		.map((e) => `[#${e.seq}] ${e.type}: ${e.payload?.message ?? e.actor}`);

	return (
		<div className="flex flex-col gap-4">
			<h1 className="text-lg font-semibold">{t(locale, "nav_tasks")}</h1>

			<div className="grid grid-cols-1 gap-4 lg:grid-cols-[320px_1fr]">
				<Panel title="Tasks & Runs">
					{tasks.length === 0 && runs.length === 0 ? (
						<p className="text-xs" style={{ color: "var(--vf-text-muted)" }}>
							{t(locale, "empty")}
						</p>
					) : (
						<ul className="flex max-h-96 flex-col gap-2 overflow-auto">
							{runs.map((r) => (
								<li key={r.id}>
									<button
										type="button"
										onClick={() => setSelectedRunId(r.id)}
										className="flex w-full cursor-pointer items-center justify-between rounded p-2 text-left text-xs"
										style={{
											background: "var(--vf-surface-elevated)",
											border: `1px solid ${r.id === activeRunId ? "var(--vf-accent)" : "var(--vf-border)"}`,
										}}
									>
										<span className="vf-mono truncate">
											{r.id.slice(0, 8)} ({r.agent_id})
										</span>
										<StatusBadge status={r.status} />
									</button>
								</li>
							))}
							{tasks.map((task) => (
								<li
									key={task.id}
									className="flex items-center justify-between rounded p-2 text-xs"
									style={{
										background: "var(--vf-surface-elevated)",
										border: "1px solid var(--vf-border)",
									}}
								>
									<span className="truncate">{task.title}</span>
									<StatusBadge status={task.status} />
								</li>
							))}
						</ul>
					)}
				</Panel>

				<div className="flex min-w-0 flex-col gap-4">
					<Panel
						title={logTab === "timeline" ? t(locale, "timeline") : t(locale, "raw_console")}
						actions={
							<>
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
							</>
						}
					>
						{logTab === "timeline" ? (
							<ul className="vf-mono flex max-h-56 flex-col gap-1 overflow-auto text-xs">
								{consoleLines.length === 0 ? (
									<li style={{ color: "var(--vf-text-muted)" }}>{t(locale, "empty")}</li>
								) : (
									consoleLines.map((line, i) => <li key={`${i}-${line.slice(0, 12)}`}>{line}</li>)
								)}
							</ul>
						) : (
							<AnsiLogConsole lines={consoleLines} />
						)}
					</Panel>

					<Panel title={t(locale, "diff_viewer")}>
						<DiffViewer
							patch={diff?.patch ?? ""}
							files={diff?.files ?? []}
							unifiedLabel={t(locale, "unified")}
							sideBySideLabel={t(locale, "side_by_side")}
						/>
					</Panel>

					<Panel title={t(locale, "verification_report")}>
						{!report ? (
							<p className="text-xs" style={{ color: "var(--vf-text-muted)" }}>
								No verification report recorded for this run yet.
							</p>
						) : (
							<div className="flex flex-col gap-2 text-xs">
								<div className="flex items-center gap-2">
									<StatusBadge status={report.status} />
									<span>{report.summary}</span>
								</div>
								{report.checks.map((ch) => (
									<div
										key={`${ch.level}-${ch.name}`}
										className="vf-mono flex items-center justify-between rounded px-2.5 py-1.5"
										style={{ background: "var(--vf-surface-elevated)" }}
									>
										<span>
											[{ch.level}] {ch.name}
										</span>
										<StatusBadge status={ch.passed ? "passed" : "failed"} />
									</div>
								))}
							</div>
						)}
					</Panel>
				</div>
			</div>
		</div>
	);
}
