import type { ProjectStatus } from "@vflow/api-client";
import {
	ActionButton,
	EmptyState,
	ErrorAlert,
	FieldLabel,
	type Locale,
	Panel,
	Skeleton,
	StatusBadge,
	TextArea,
	t,
	tStatus,
} from "@vflow/ui";
import {
	AlertTriangle,
	FileCode2,
	GitBranch,
	GitCommitHorizontal,
	Layers,
	Save,
} from "lucide-react";

export interface ProjectGitStatusPanelProps {
	locale: Locale;
	activeId: string;
	status: ProjectStatus | undefined;
	isLoading: boolean;
	isFetching: boolean;
	error: Error | null;
	configDraft: string;
	saving: boolean;
	onConfigDraftChange: (value: string) => void;
	onSaveConfig: () => void;
	onRetry: () => void;
}

export function ProjectGitStatusPanel({
	locale,
	activeId,
	status,
	isLoading,
	isFetching,
	error,
	configDraft,
	saving,
	onConfigDraftChange,
	onSaveConfig,
	onRetry,
}: ProjectGitStatusPanelProps) {
	return (
		<Panel
			title={t(locale, "workspace_git_status")}
			icon={<GitBranch size={14} />}
			tone={status?.is_dirty ? "approval" : "succeeded"}
			actions={
				status && (
					<ActionButton
						variant="primary"
						size="sm"
						icon={<Save size={13} aria-hidden="true" />}
						loading={saving}
						disabled={!activeId || isFetching}
						onClick={onSaveConfig}
					>
						{t(locale, "save_config")}
					</ActionButton>
				)
			}
		>
			{isLoading && activeId ? (
				<Skeleton className="h-32 w-full" />
			) : error ? (
				<ErrorAlert message={error.message} onRetry={onRetry} retryLabel={t(locale, "retry")} />
			) : !status ? (
				<EmptyState icon={<GitBranch size={18} />} title={t(locale, "select_project_hint")} />
			) : (
				<div className="flex flex-col gap-3 text-[15px]">
					<div className="flex flex-wrap items-center gap-2">
						<span
							className="vf-mono inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[13px] font-semibold"
							style={{
								background: "var(--vf-surface-elevated)",
								border: "1px solid var(--vf-border)",
							}}
						>
							<GitBranch size={12} aria-hidden="true" style={{ color: "var(--vf-accent)" }} />
							<span>{status.branch}</span>
						</span>
						<StatusBadge
							status={status.is_dirty ? "dirty" : "clean"}
							label={tStatus(locale, status.is_dirty ? "dirty" : "clean")}
						/>
						<span
							className="vf-mono inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[13px]"
							style={{
								background: "var(--vf-surface-elevated)",
								border: "1px solid var(--vf-border-subtle)",
								color: "var(--vf-text-muted)",
							}}
						>
							<GitCommitHorizontal size={12} aria-hidden="true" />
							<span>{status.head_commit.slice(0, 8)}</span>
						</span>
					</div>

					<div className="flex flex-wrap items-center gap-1.5">
						<span
							className="inline-flex items-center gap-1 text-[13px]"
							style={{ color: "var(--vf-text-muted)" }}
						>
							<Layers size={12} aria-hidden="true" />
							<span>Stack:</span>
						</span>
						{status.detected_stack.map((tech) => (
							<span
								key={tech}
								className="vf-mono rounded px-2 py-0.5 text-xs"
								style={{
									background: "var(--vf-accent-bg)",
									border: "1px solid var(--vf-accent-border)",
									color: "var(--vf-accent-fg)",
								}}
							>
								{tech}
							</span>
						))}
					</div>

					{status.is_dirty && status.dirty_files.length > 0 && (
						<div
							className="rounded-md p-2.5"
							style={{
								background: "var(--vf-approval-bg)",
								border: "1px solid var(--vf-approval-border)",
							}}
						>
							<div className="mb-1.5 flex items-center gap-1.5 font-semibold">
								<AlertTriangle
									size={13}
									aria-hidden="true"
									style={{ color: "var(--vf-approval-fg)" }}
								/>
								<span>{t(locale, "dirty_tree_warning")}</span>
							</div>
							<ul className="vf-mono max-h-28 overflow-auto text-[13px]">
								{status.dirty_files.map((f) => (
									<li key={f}>{f}</li>
								))}
							</ul>
						</div>
					)}

					<div className="flex flex-col gap-1.5">
						<FieldLabel htmlFor="vflow-config-draft">
							<span className="inline-flex items-center gap-1.5">
								<FileCode2 size={12} aria-hidden="true" />
								<span>.vflow/config.yaml</span>
							</span>
						</FieldLabel>
						<TextArea
							id="vflow-config-draft"
							rows={8}
							value={configDraft}
							onChange={(e) => onConfigDraftChange(e.target.value)}
							className="vf-mono"
						/>
					</div>
				</div>
			)}
		</Panel>
	);
}
