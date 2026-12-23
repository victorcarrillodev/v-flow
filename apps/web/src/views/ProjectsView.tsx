import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ActionButton, Panel, StatusBadge, t } from "@vflow/ui";
import { useState } from "react";
import { apiClient, useAppStore } from "../store/appStore.js";

export function ProjectsView() {
	const qc = useQueryClient();
	const { locale, selectedProjectId, setSelectedProjectId } = useAppStore();
	const [name, setName] = useState("");
	const [repoPath, setRepoPath] = useState("");

	const { data: projects = [] } = useQuery({
		queryKey: ["projects"],
		queryFn: () => apiClient.listProjects(),
	});
	const activeId = selectedProjectId || projects[0]?.id || "";

	const { data: status } = useQuery({
		queryKey: ["project-status", activeId],
		queryFn: () => apiClient.getProjectStatus(activeId),
		enabled: activeId !== "",
	});

	const registerMutation = useMutation({
		mutationFn: () => apiClient.createProject({ name, repo_path: repoPath }),
		onSuccess: (proj) => {
			setName("");
			setRepoPath("");
			setSelectedProjectId(proj.id);
			void qc.invalidateQueries({ queryKey: ["projects"] });
		},
	});

	const scanMutation = useMutation({
		mutationFn: (projectId: string) => apiClient.triggerDiscoveryScan(projectId),
		onSuccess: () => void qc.invalidateQueries({ queryKey: ["capabilities"] }),
	});

	return (
		<div className="flex flex-col gap-4">
			<h1 className="text-lg font-semibold">{t(locale, "nav_projects")}</h1>

			<Panel title={t(locale, "register_project")}>
				<form
					className="flex flex-wrap gap-2"
					onSubmit={(e) => {
						e.preventDefault();
						if (name && repoPath) registerMutation.mutate();
					}}
				>
					<input
						value={name}
						onChange={(e) => setName(e.target.value)}
						placeholder="Project name"
						className="rounded px-3 py-1.5 text-xs outline-none"
						style={{
							background: "var(--vf-surface-elevated)",
							border: "1px solid var(--vf-border)",
						}}
					/>
					<input
						value={repoPath}
						onChange={(e) => setRepoPath(e.target.value)}
						placeholder="/abs/path/to/git-repo"
						className="vf-mono min-w-64 flex-1 rounded px-3 py-1.5 text-xs outline-none"
						style={{
							background: "var(--vf-surface-elevated)",
							border: "1px solid var(--vf-border)",
						}}
					/>
					<ActionButton type="submit" variant="primary">
						{t(locale, "register_project")}
					</ActionButton>
				</form>
			</Panel>

			<div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
				<Panel title="Registered Repositories">
					{projects.length === 0 ? (
						<p className="text-xs" style={{ color: "var(--vf-text-muted)" }}>
							{t(locale, "empty")}
						</p>
					) : (
						<ul className="flex flex-col gap-2">
							{projects.map((p) => (
								<li
									key={p.id}
									className="flex items-center justify-between gap-2 rounded p-2.5"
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
											className="vf-mono truncate text-xs"
											style={{ color: "var(--vf-text-muted)" }}
										>
											{p.repo_path}
										</div>
									</button>
									<ActionButton onClick={() => scanMutation.mutate(p.id)}>
										{t(locale, "scan_caps")}
									</ActionButton>
								</li>
							))}
						</ul>
					)}
				</Panel>

				<Panel title="Workspace & Git Status">
					{!status ? (
						<p className="text-xs" style={{ color: "var(--vf-text-muted)" }}>
							Select a project to inspect branch, dirty tree guard, and .vflow/config.yaml draft.
						</p>
					) : (
						<div className="flex flex-col gap-3 text-xs">
							<div className="flex items-center gap-2">
								<span className="vf-mono font-semibold">{status.branch}</span>
								<StatusBadge status={status.is_dirty ? "needs_approval" : "succeeded"} />
								<span className="vf-mono" style={{ color: "var(--vf-text-muted)" }}>
									{status.head_commit.slice(0, 8)}
								</span>
							</div>
							<div>
								Stack: <span className="vf-mono">{status.detected_stack.join(", ")}</span>
							</div>
							{status.config_draft_yaml && (
								<pre
									className="vf-mono max-h-56 overflow-auto rounded p-2.5 text-xs"
									style={{ background: "var(--vf-bg)", border: "1px solid var(--vf-border)" }}
								>
									{status.config_draft_yaml}
								</pre>
							)}
						</div>
					)}
				</Panel>
			</div>
		</div>
	);
}
