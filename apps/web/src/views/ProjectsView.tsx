import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
	ActionButton,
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
} from "@vflow/ui";
import { ArrowUp, FolderGit2, FolderOpen, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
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
				toast.error(err instanceof Error ? err.message : "Folder picker failed");
				return;
			}
		}
		setBrowserOpen(true);
	};

	const status = statusQ.data;

	return (
		<div className="flex flex-col gap-4">
			<h1 className="text-lg font-semibold tracking-tight">{t(locale, "nav_projects")}</h1>

			<Panel title={t(locale, "register_project")}>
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
					<div className="grid grid-cols-1 gap-2 md:grid-cols-[180px_1fr_140px_auto]">
						<div className="flex flex-col gap-1">
							<FieldLabel htmlFor="proj-name">{t(locale, "project_name_placeholder")}</FieldLabel>
							<TextInput
								id="proj-name"
								value={name}
								onChange={(e) => setName(e.target.value)}
								placeholder={t(locale, "project_name_placeholder")}
							/>
						</div>
						<div className="flex flex-col gap-1">
							<FieldLabel htmlFor="proj-path">{t(locale, "repo_path_placeholder")}</FieldLabel>
							<div className="flex gap-1.5">
								<TextInput
									id="proj-path"
									value={repoPath}
									onChange={(e) => setRepoPath(e.target.value)}
									placeholder={t(locale, "repo_path_placeholder")}
									className="vf-mono min-w-0 flex-1"
								/>
								<ActionButton onClick={() => void handlePickFolder()}>
									<FolderOpen size={14} aria-hidden="true" />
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
							<ActionButton type="submit" variant="primary" loading={registerMutation.isPending}>
								{t(locale, "register_project")}
							</ActionButton>
						</div>
					</div>
				</form>
			</Panel>

			<div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
				<Panel title={t(locale, "registered_repos")}>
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
							icon={<FolderGit2 size={24} />}
							title={t(locale, "empty")}
							description={t(locale, "no_projects_hint")}
						/>
					) : (
						<ul className="flex flex-col gap-2">
							{projects.map((p) => (
								<li
									key={p.id}
									className="flex items-center justify-between gap-2 rounded-md p-2.5"
									style={{
										background: "var(--vf-surface-elevated)",
										border: `1px solid ${p.id === activeId ? "var(--vf-accent)" : "var(--vf-border)"}`,
									}}
								>
									<button
										type="button"
										className="min-w-0 flex-1 cursor-pointer text-left"
										onClick={() => setSelectedProjectId(p.id)}
									>
										<div className="text-xs font-semibold">{p.name}</div>
										<div
											className="vf-mono truncate text-[11px]"
											style={{ color: "var(--vf-text-muted)" }}
										>
											{p.repo_path}
										</div>
									</button>
									<div className="flex shrink-0 gap-1.5">
										<ActionButton
											loading={scanMutation.isPending && scanMutation.variables === p.id}
											onClick={() => scanMutation.mutate(p.id)}
										>
											{t(locale, "scan_caps")}
										</ActionButton>
										<ActionButton
											variant="danger"
											ariaLabel={`${t(locale, "delete")} ${p.name}`}
											onClick={() => setDeleteTargetId(p.id)}
										>
											<Trash2 size={13} aria-hidden="true" />
										</ActionButton>
									</div>
								</li>
							))}
						</ul>
					)}
				</Panel>

				<Panel
					title={t(locale, "workspace_git_status")}
					actions={
						status && (
							<ActionButton
								variant="primary"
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
						<EmptyState title={t(locale, "select_project_hint")} />
					) : (
						<div className="flex flex-col gap-3 text-xs">
							<div className="flex flex-wrap items-center gap-2">
								<span className="vf-mono font-semibold">{status.branch}</span>
								<StatusBadge
									status={status.is_dirty ? "needs_approval" : "succeeded"}
									label={status.is_dirty ? "dirty" : "clean"}
								/>
								<span className="vf-mono" style={{ color: "var(--vf-text-muted)" }}>
									{status.head_commit.slice(0, 8)}
								</span>
							</div>

							<div>
								<span style={{ color: "var(--vf-text-muted)" }}>Stack: </span>
								<span className="vf-mono">{status.detected_stack.join(", ")}</span>
							</div>

							{status.is_dirty && status.dirty_files.length > 0 && (
								<div
									className="rounded-md p-2.5"
									style={{
										background: "var(--vf-approval-tint)",
										border: "1px solid var(--vf-approval)",
									}}
								>
									<div className="mb-1 font-semibold">{t(locale, "dirty_tree_warning")}</div>
									<ul className="vf-mono max-h-28 overflow-auto text-[11px]">
										{status.dirty_files.map((f) => (
											<li key={f}>{f}</li>
										))}
									</ul>
								</div>
							)}

							<div className="flex flex-col gap-1">
								<FieldLabel htmlFor="vflow-config-draft">.vflow/config.yaml</FieldLabel>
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

			{/* Web Directory Explorer Modal */}
			<ModalDialog
				open={browserOpen}
				onOpenChange={setBrowserOpen}
				title={t(locale, "directory_explorer")}
				maxWidthClass="max-w-xl"
			>
				<div className="flex flex-col gap-3 text-xs">
					<div className="flex items-center gap-2">
						<ActionButton
							disabled={!dirQ.data?.parent_path}
							onClick={() => setBrowsePath(dirQ.data?.parent_path ?? "")}
						>
							<ArrowUp size={13} aria-hidden="true" />
							{t(locale, "up_directory")}
						</ActionButton>
						<span
							className="vf-mono min-w-0 flex-1 truncate rounded px-2 py-1"
							style={{ background: "var(--vf-surface-elevated)" }}
						>
							{dirQ.data?.current_path ?? browsePath}
						</span>
						<ActionButton
							variant="primary"
							onClick={() => {
								const chosen = dirQ.data?.current_path;
								if (chosen) {
									setRepoPath(chosen);
									if (!name.trim()) {
										const parts = chosen.split("/").filter(Boolean);
										setName(parts[parts.length - 1] ?? "");
									}
								}
								setBrowserOpen(false);
							}}
						>
							{t(locale, "select_folder")}
						</ActionButton>
					</div>

					{dirQ.isLoading ? (
						<Skeleton className="h-40 w-full" />
					) : dirQ.error ? (
						<ErrorAlert message={dirQ.error.message} />
					) : (
						<ul
							className="max-h-64 overflow-auto rounded-md"
							style={{ border: "1px solid var(--vf-border)" }}
						>
							{(dirQ.data?.entries ?? []).map((entry) => (
								<li
									key={entry.path}
									className="flex items-center justify-between gap-2 px-3 py-2"
									style={{ borderBottom: "1px solid var(--vf-border)" }}
								>
									<button
										type="button"
										onClick={() => setBrowsePath(entry.path)}
										className="vf-mono flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left hover:opacity-80"
									>
										<FolderOpen size={14} aria-hidden="true" />
										<span className="truncate">{entry.name}</span>
										{entry.is_git_repo && (
											<StatusBadge status="succeeded" label={t(locale, "git_repo_badge")} />
										)}
									</button>
									<ActionButton
										onClick={() => {
											setRepoPath(entry.path);
											if (!name.trim()) setName(entry.name);
											setBrowserOpen(false);
										}}
									>
										{t(locale, "confirm")}
									</ActionButton>
								</li>
							))}
						</ul>
					)}
				</div>
			</ModalDialog>

			{/* Delete Confirmation Dialog */}
			<ModalDialog
				open={deleteTargetId !== ""}
				onOpenChange={(open) => {
					if (!open) setDeleteTargetId("");
				}}
				title={t(locale, "delete")}
				description="This removes the project registration from SQLite without deleting files on disk."
			>
				<div className="flex justify-end gap-2">
					<ActionButton onClick={() => setDeleteTargetId("")}>{t(locale, "cancel")}</ActionButton>
					<ActionButton
						variant="danger"
						loading={deleteMutation.isPending}
						onClick={() => deleteMutation.mutate(deleteTargetId)}
					>
						{t(locale, "confirm")}
					</ActionButton>
				</div>
			</ModalDialog>
		</div>
	);
}
