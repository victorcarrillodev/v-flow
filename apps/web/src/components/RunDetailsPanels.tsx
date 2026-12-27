import type { DiffReport, DomainEvent, VerificationReport } from "@vflow/api-client";
import {
	ActionButton,
	AnsiLogConsole,
	DiffViewer,
	EmptyState,
	getStatusMeta,
	type Locale,
	Panel,
	StatusBadge,
	TextInput,
	t,
	tStatus,
} from "@vflow/ui";
import { BadgeCheck, FileDiff, ListFilter, Search, Terminal } from "lucide-react";
import { useMemo } from "react";

interface RunDetailsPanelsProps {
	locale: Locale;
	logTab: "timeline" | "ansi";
	onLogTabChange: (tab: "timeline" | "ansi") => void;
	eventFilter: string;
	onEventFilterChange: (val: string) => void;
	filteredEvents: DomainEvent[];
	diff?: DiffReport;
	report?: VerificationReport;
}

export function RunDetailsPanels({
	locale,
	logTab,
	onLogTabChange,
	eventFilter,
	onEventFilterChange,
	filteredEvents,
	diff,
	report,
}: RunDetailsPanelsProps) {
	const consoleLines = useMemo(
		() => filteredEvents.map((e) => `[#${e.seq}] ${e.type}: ${e.payload?.message ?? e.actor}`),
		[filteredEvents],
	);

	return (
		<div className="flex min-w-0 flex-col gap-4">
			<Panel
				title={logTab === "timeline" ? t(locale, "timeline") : t(locale, "raw_console")}
				icon={logTab === "timeline" ? <ListFilter size={14} /> : <Terminal size={14} />}
				tone="accent"
				count={filteredEvents.length}
				actions={
					<div className="flex flex-wrap items-center gap-1.5">
						<TextInput
							aria-label="Filter events"
							leadingIcon={<Search size={12} />}
							value={eventFilter}
							onChange={(e) => onEventFilterChange(e.target.value)}
							placeholder="filter events..."
							className="w-40"
						/>
						<ActionButton
							size="sm"
							variant={logTab === "timeline" ? "primary" : "default"}
							icon={<ListFilter size={12} aria-hidden="true" />}
							onClick={() => onLogTabChange("timeline")}
						>
							{t(locale, "timeline")}
						</ActionButton>
						<ActionButton
							size="sm"
							variant={logTab === "ansi" ? "primary" : "default"}
							icon={<Terminal size={12} aria-hidden="true" />}
							onClick={() => onLogTabChange("ansi")}
						>
							{t(locale, "raw_console")}
						</ActionButton>
					</div>
				}
			>
				{logTab === "timeline" ? (
					filteredEvents.length === 0 ? (
						<EmptyState icon={<Terminal size={18} />} title={t(locale, "waiting_output")} />
					) : (
						<ul className="vf-mono flex max-h-64 flex-col gap-1.5 overflow-auto text-[13.5px]">
							{filteredEvents.map((evt) => (
								<li
									key={evt.id}
									className="vf-card flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5"
								>
									<span className="vf-tabular">
										<span style={{ color: "var(--vf-text-muted)" }}>#{evt.seq}</span>{" "}
										<strong style={{ color: "var(--vf-accent-fg)" }}>{evt.type}</strong>{" "}
										{evt.payload?.message ?? ""}
									</span>
									<span className="text-xs" style={{ color: "var(--vf-text-muted)" }}>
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

			<Panel title={t(locale, "diff_viewer")} icon={<FileDiff size={14} />} tone="accent">
				<DiffViewer
					patch={diff?.patch ?? ""}
					files={diff?.files ?? []}
					unifiedLabel={t(locale, "unified")}
					sideBySideLabel={t(locale, "side_by_side")}
					emptyLabel={t(locale, "no_diff")}
					noFilesLabel={t(locale, "no_files")}
				/>
			</Panel>

			<Panel
				title={t(locale, "verification_report")}
				icon={<BadgeCheck size={14} />}
				tone={report ? getStatusMeta(report.status).tone : "verifying"}
			>
				{!report ? (
					<EmptyState icon={<BadgeCheck size={18} />} title={t(locale, "no_report_yet")} />
				) : (
					<div className="flex flex-col gap-2 text-sm">
						<div className="flex items-center gap-2">
							<StatusBadge status={report.status} label={tStatus(locale, report.status)} />
							<span>{report.summary}</span>
						</div>
						{report.checks.map((ch) => (
							<div
								key={`${ch.level}-${ch.name}`}
								className="vf-card vf-mono flex flex-col gap-1 px-3 py-2"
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
										className="whitespace-pre-wrap break-words text-xs"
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
	);
}
