import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
	ActionButton,
	EmptyState,
	ErrorAlert,
	FieldLabel,
	IconWell,
	PageHeader,
	Panel,
	Skeleton,
	StatusBadge,
	TextArea,
	TextInput,
	t,
	toast,
	tStatus,
} from "@vflow/ui";
import {
	AlertTriangle,
	FileCode2,
	FolderGit2,
	FolderOpen,
	GitBranch,
	GitCommitHorizontal,
	Layers,
	Plus,
	Save,
	ScanSearch,
	Trash2,
} from "lucide-react";
import { useEffect, useState } from "react";
import { DeleteProjectModal, DirectoryExplorerModal } from "../components/ProjectModals.js";
import { apiClient, useAppStore } from "../store/appStore.js";

type TauriDialogWindow = Window & {
	__TAURI__?: {
		core?: {
			invoke?: <T>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
		};
	};
};

export function ProjectsView() {
	const qc = useQueryClient();
	const { locale, selectedProjectId, setSelectedProjectId } = useAppStore();
	const [name, setName] = useState("");
	const [repoPath, setRepoPath] = useState("");
	const [defaultBranch, setDefaultBranch] = useState("");
	const [formError, setFormError] = useState("");
	const [configDraft, setConfigDraft] = useState("");
	const [browserOpen, setBrowserOpen] = useState(false);
	const [browsePath, setBrowsePath] = useState<string>("");
	const [deleteTargetId, setDeleteTargetId] = useState<string>("");

	const projectsQ = useQuery({ queryKey: ["projects"], queryFn: () => apiClient.listProjects() });
	const projects = projectsQ.data ?? [];
	const activeId = selectedProjectId || projects[0]?.id || "";

	const statusQ = useQuery({
		queryKey: ["project-status", activeId],
		queryFn: () => apiClient.getProjectStatus(activeId),
		enabled: activeId !== "",
	});

	const dirQ = useQuery({
		queryKey: ["fs-dirs", browsePath],
		queryFn: () => apiClient.listDirectories(browsePath || undefined),
		enabled: browserOpen,
	});

	useEffect(() => {
		if (statusQ.data?.config_draft_yaml) {
			setConfigDraft(statusQ.data.config_draft_yaml);
		}
	}, [statusQ.data?.config_draft_yaml, activeId]);

	const registerMutation = useMutation({
		mutationFn: () =>
			apiClient.createProject({
				name: name.trim(),
				repo_path: repoPath.trim(),
				default_branch: defaultBranch.trim() || undefined,
			}),
		onSuccess: (proj) => {
			setFormError("");
			setName("");
			setRepoPath("");
			setDefaultBranch("");
			setSelectedProjectId(proj.id);
			toast.success(`${t(locale, "project_registered")}: ${proj.name}`);
			void qc.invalidateQueries({ queryKey: ["projects"] });
		},
		onError: (err) => {
			const msg = err instanceof Error ? err.message : "Failed to register project";
			setFormError(msg);
			toast.error(msg);
		},
	});

	const deleteMutation = useMutation({
		mutationFn: (id: string) => apiClient.deleteProject(id),
		onSuccess: (_, id) => {
			if (selectedProjectId === id) setSelectedProjectId("");
			setDeleteTargetId("");
			toast.success(t(locale, "project_deleted"));
			void qc.invalidateQueries({ queryKey: ["projects"] });
		},
		onError: (err) => toast.error(err instanceof Error ? err.message : "Delete failed"),
	});

	const scanMutation = useMutation({
		mutationFn: (projectId: string) => apiClient.triggerDiscoveryScan(projectId),
		onSuccess: (res) => {
			toast.success(`${t(locale, "scan_completed")} (${res.discovered} / ${res.quarantined})`);
			void qc.invalidateQueries({ queryKey: ["capabilities"] });
			void qc.invalidateQueries({ queryKey: ["approvals"] });
		},
		onError: (err) => toast.error(err instanceof Error ? err.message : "Scan failed"),
	});

	const saveConfigMutation = useMutation({
		mutationFn: () => apiClient.saveProjectConfig(activeId, configDraft),
		onSuccess: () => {
			toast.success(t(locale, "config_saved"));
			void qc.invalidateQueries({ queryKey: ["project-status", activeId] });
		},
		onError: (err) => toast.error(err instanceof Error ? err.message : "Failed to save config"),
	});

	const handlePickFolder = async () => {
		const invoke = (window as TauriDialogWindow).__TAURI__?.core?.invoke;
		if (typeof invoke === "function") {
			try {
				const selected = await invoke<string | null>("pick_project_folder");
				if (selected) {
					setRepoPath(selected);
					if (!name.trim()) {
						const parts = selected.split("/").filter(Boolean);
						setName(parts[parts.length - 1] ?? "");
					}
				}
				return;
			} catch (err) {
				toast.warning(err instanceof Error ? err.message : "Native folder picker unavailable");
			}
		}
		setBrowserOpen(true);
	};

	const status = statusQ.data;

	return (
		<div className="flex flex-col gap-4">
			<PageHeader
				icon={<FolderGit2 size={18} />}
				tone="accent"
				title={t(locale, "nav_projects")}
				subtitle={t(locale, "projects_subtitle")}
			/>

			<Panel title={t(locale, "register_project")} icon={<Plus size={14} />} tone="accent">
				<form
					className="flex flex-col gap-3"
					onSubmit={(e) => {
						e.preventDefault();
						if (!name.trim() || !repoPath.trim()) {
							setFormError("Project name and repository path are required.");
							return;
						}
						registerMutation.mutate();
					}}
				>
					{formError && <ErrorAlert message={formError} />}
					<div className="grid grid-cols-1 gap-2.5 md:grid-cols-[180px_1fr_140px_auto]">
						<div className="flex flex-col gap-1">
							<FieldLabel htmlFor="proj-name">{t(locale, "project_name_label")}</FieldLabel>
							<TextInput
								id="proj-name"
								value={name}
								onChange={(e) => setName(e.target.value)}
								placeholder={t(locale, "project_name_placeholder")}
							/>
						</div>
						<div className="flex flex-col gap-1">
							<FieldLabel htmlFor="proj-path">{t(locale, "repo_path_label")}</FieldLabel>
							<div className="flex gap-1.5">
								<TextInput
									id="proj-path"
									value={repoPath}
									onChange={(e) => setRepoPath(e.target.value)}
									placeholder={t(locale, "repo_path_placeholder")}
									className="vf-mono min-w-0 flex-1"
								/>
								<ActionButton
									icon={<FolderOpen size={14} aria-hidden="true" />}
									onClick={() => void handlePickFolder()}
								>
									<span>{t(locale, "select_folder")}</span>
								</ActionButton>
							</div>
						</div>
						<div className="flex flex-col gap-1">
							<FieldLabel htmlFor="proj-branch">{t(locale, "default_branch")}</FieldLabel>
							<TextInput
								id="proj-branch"
								value={defaultBranch}
								onChange={(e) => setDefaultBranch(e.target.value)}
								placeholder="main"
								className="vf-mono"
							/>
						</div>
						<div className="flex items-end">
							<ActionButton
								type="submit"
								variant="primary"
								icon={<Plus size={14} aria-hidden="true" />}
								loading={registerMutation.isPending}
							>
								{t(locale, "register_project")}
							</ActionButton>
						</div>
					</div>
				</form>
			</Panel>

			<div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
				<Panel
					title={t(locale, "registered_repos")}
					icon={<FolderGit2 size={14} />}
					tone="accent"
					count={projects.length}
				>
					{projectsQ.isLoading ? (
						<Skeleton className="h-24 w-full" />
					) : projectsQ.error ? (
						<ErrorAlert
							message={projectsQ.error.message}
							onRetry={() => void projectsQ.refetch()}
							retryLabel={t(locale, "retry")}
						/>
					) : projects.length === 0 ? (
						<EmptyState
							icon={<FolderGit2 size={20} />}
							title={t(locale, "empty")}
							description={t(locale, "no_projects_hint")}
						/>
					) : (
						<ul className="flex flex-col gap-2">
							{projects.map((p) => {
								const selected = p.id === activeId;
								return (
									<li
										key={p.id}
										className="vf-card vf-card-interactive flex items-center justify-between gap-2 p-2.5"
										style={{
											borderColor: selected ? "var(--vf-accent)" : undefined,
											boxShadow: selected ? "0 0 0 1px var(--vf-accent-glow)" : undefined,
										}}
									>
										<button
											type="button"
											className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-left"
											onClick={() => setSelectedProjectId(p.id)}
										>
											<IconWell tone={selected ? "accent" : "neutral"} size="sm">
												<FolderGit2 size={14} />
											</IconWell>
											<div className="min-w-0">
												<div className="truncate text-[15px] font-semibold">{p.name}</div>
												<div
													className="vf-mono truncate text-[13px]"
													style={{ color: "var(--vf-text-muted)" }}
												>
													{p.repo_path}
												</div>
											</div>
										</button>
										<div className="flex shrink-0 gap-1.5">
											<ActionButton
												size="sm"
												icon={<ScanSearch size={13} aria-hidden="true" />}
												loading={scanMutation.isPending && scanMutation.variables === p.id}
												onClick={() => scanMutation.mutate(p.id)}
											>
												{t(locale, "scan_caps")}
											</ActionButton>
											<ActionButton
												variant="danger"
												size="sm"
												ariaLabel={`${t(locale, "delete")} ${p.name}`}
												onClick={() => setDeleteTargetId(p.id)}
											>
												<Trash2 size={13} aria-hidden="true" />
											</ActionButton>
										</div>
									</li>
								);
							})}
						</ul>
					)}
				</Panel>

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
								loading={saveConfigMutation.isPending}
								onClick={() => saveConfigMutation.mutate()}
							>
								{t(locale, "save_config")}
							</ActionButton>
						)
					}
				>
					{statusQ.isLoading && activeId ? (
						<Skeleton className="h-32 w-full" />
					) : statusQ.error ? (
						<ErrorAlert
							message={statusQ.error.message}
							onRetry={() => void statusQ.refetch()}
							retryLabel={t(locale, "retry")}
						/>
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
									onChange={(e) => setConfigDraft(e.target.value)}
									className="vf-mono"
								/>
							</div>
						</div>
					)}
				</Panel>
			</div>

			<DirectoryExplorerModal
				open={browserOpen}
				onOpenChange={setBrowserOpen}
				locale={locale}
				browsePath={browsePath}
				onBrowsePathChange={setBrowsePath}
				dirData={dirQ.data}
				isLoading={dirQ.isLoading}
				error={dirQ.error}
				onSelectFolder={(chosen, fallbackName) => {
					setRepoPath(chosen);
					if (!name.trim() && fallbackName) setName(fallbackName);
				}}
			/>

			<DeleteProjectModal
				open={deleteTargetId !== ""}
				onClose={() => setDeleteTargetId("")}
				locale={locale}
				loading={deleteMutation.isPending}
				onConfirm={() => deleteMutation.mutate(deleteTargetId)}
			/>
		</div>
	);
}
