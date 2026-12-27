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
	TextInput,
	t,
	toast,
} from "@vflow/ui";
import { FolderGit2, FolderOpen, Plus, ScanSearch, Trash2 } from "lucide-react";
import { useEffect, useState } from "react";
import { ProjectGitStatusPanel } from "../components/ProjectGitStatusPanel.js";
import { DeleteProjectModal, DirectoryExplorerModal } from "../components/ProjectModals.js";
import { apiClient, useAppStore } from "../store/appStore.js";
import { invokeTauri } from "../store/daemonConnection.js";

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
		setConfigDraft(statusQ.data?.config_draft_yaml ?? "");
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
		mutationFn: ({ projectId, yaml }: { projectId: string; yaml: string }) =>
			apiClient.saveProjectConfig(projectId, yaml),
		onSuccess: (_, vars) => {
			toast.success(t(locale, "config_saved"));
			void qc.invalidateQueries({ queryKey: ["project-status", vars.projectId] });
		},
		onError: (err) => toast.error(err instanceof Error ? err.message : "Failed to save config"),
	});

	const handlePickFolder = async () => {
		try {
			const selected = await invokeTauri<string | null>("pick_project_folder");
			if (selected !== undefined) {
				if (selected) {
					setRepoPath(selected);
					if (!name.trim()) {
						const parts = selected.split("/").filter(Boolean);
						setName(parts[parts.length - 1] ?? "");
					}
				}
				return;
			}
		} catch (err) {
			toast.warning(err instanceof Error ? err.message : "Native folder picker unavailable");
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

				<ProjectGitStatusPanel
					locale={locale}
					activeId={activeId}
					status={status}
					isLoading={statusQ.isLoading}
					isFetching={statusQ.isFetching}
					error={statusQ.error}
					configDraft={configDraft}
					saving={saveConfigMutation.isPending}
					onConfigDraftChange={setConfigDraft}
					onSaveConfig={() => saveConfigMutation.mutate({ projectId: activeId, yaml: configDraft })}
					onRetry={() => void statusQ.refetch()}
				/>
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
				projectName={projects.find((p) => p.id === deleteTargetId)?.name}
				loading={deleteMutation.isPending}
				onConfirm={() => deleteMutation.mutate(deleteTargetId)}
			/>
		</div>
	);
}
