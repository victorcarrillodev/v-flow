import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
	ActionButton,
	EmptyState,
	ErrorAlert,
	FieldLabel,
	IconWell,
	PageHeader,
	Panel,
	SelectInput,
	Skeleton,
	StatusBadge,
	TextInput,
	t,
	toast,
} from "@vflow/ui";
import { FileCheck2, Globe, Lock, Moon, Save, Search, Settings, Shield, Sun } from "lucide-react";
import { useState } from "react";
import { apiClient, useAppStore } from "../store/appStore.js";

export function SettingsAuditView() {
	const qc = useQueryClient();
	const { locale, theme, selectedProjectId, toggleTheme, toggleLocale } = useAppStore();
	const [actorFilter, setActorFilter] = useState("");
	const [actionFilter, setActionFilter] = useState("");
	const [runFilter, setRunFilter] = useState("");
	const [auditAllProjects, setAuditAllProjects] = useState(true);

	const [editingPolicyId, setEditingPolicyId] = useState<string>("");
	const [policyName, setPolicyName] = useState("Default Supervised Policy");
	const [policyScope, setPolicyScope] = useState("global");
	const [policyTargetId, setPolicyTargetId] = useState("");
	const [autonomyMode, setAutonomyMode] = useState<"manual" | "supervised" | "auto_limited">(
		"supervised",
	);

	const projectsQ = useQuery({ queryKey: ["projects"], queryFn: () => apiClient.listProjects() });
	const effectivePolicyTargetId =
		policyScope === "project"
			? policyTargetId || selectedProjectId || projectsQ.data?.[0]?.id || ""
			: "";
	const auditProjectId = auditAllProjects ? undefined : selectedProjectId || undefined;
	const logsQ = useQuery({
		queryKey: ["audit", auditProjectId, actorFilter, actionFilter, runFilter],
		queryFn: () =>
			apiClient.listAuditLogs(auditProjectId, 100, {
				actor: actorFilter.trim() || undefined,
				action: actionFilter.trim() || undefined,
				runId: runFilter.trim() || undefined,
			}),
	});
	const policiesQ = useQuery({
		queryKey: ["policies"],
		queryFn: () => apiClient.listPolicies(),
	});

	const upsertPolicyMutation = useMutation({
		mutationFn: () =>
			apiClient.upsertPolicy({
				id: editingPolicyId || undefined,
				name: policyName.trim(),
				scope: policyScope,
				autonomy_mode: autonomyMode,
				target_id: effectivePolicyTargetId || undefined,
			}),
		onSuccess: () => {
			toast.success(t(locale, "policy_saved"));
			setEditingPolicyId("");
			void qc.invalidateQueries({ queryKey: ["policies"] });
			void qc.invalidateQueries({ queryKey: ["audit"] });
		},
		onError: (err) => toast.error(err instanceof Error ? err.message : "Policy save failed"),
	});

	const logs = logsQ.data ?? [];
	const policies = policiesQ.data ?? [];

	return (
		<div className="flex flex-col gap-4">
			<PageHeader
				icon={<Settings size={18} />}
				tone="neutral"
				title={t(locale, "nav_settings")}
				subtitle={t(locale, "settings_subtitle")}
			/>

			<div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
				<Panel title={t(locale, "prefs_security")} icon={<Lock size={14} />} tone="accent">
					<div className="flex flex-col gap-3 text-[15px]">
						<div className="vf-card flex items-center justify-between p-2.5">
							<span className="flex items-center gap-2 font-medium">
								<IconWell tone="accent" size="xs">
									{theme === "dark" ? <Moon size={12} /> : <Sun size={12} />}
								</IconWell>
								<span>
									{t(locale, "toggle_theme")} ({theme})
								</span>
							</span>
							<ActionButton
								size="sm"
								icon={
									theme === "dark" ? (
										<Sun size={13} aria-hidden="true" />
									) : (
										<Moon size={13} aria-hidden="true" />
									)
								}
								onClick={toggleTheme}
							>
								{t(locale, "toggle_theme")}
							</ActionButton>
						</div>
						<div className="vf-card flex items-center justify-between p-2.5">
							<span className="flex items-center gap-2 font-medium">
								<IconWell tone="verifying" size="xs">
									<Globe size={12} />
								</IconWell>
								<span>Language ({locale})</span>
							</span>
							<ActionButton
								size="sm"
								icon={<Globe size={13} aria-hidden="true" />}
								onClick={toggleLocale}
							>
								{t(locale, "toggle_lang")}
							</ActionButton>
						</div>
						<div
							className="flex items-start gap-2.5 rounded-md p-3"
							style={{
								background: "var(--vf-succeeded-bg)",
								border: "1px solid var(--vf-succeeded-border)",
								color: "var(--vf-text-secondary)",
							}}
						>
							<Lock
								size={14}
								aria-hidden="true"
								className="mt-0.5 shrink-0"
								style={{ color: "var(--vf-succeeded-fg)" }}
							/>
							<span>{t(locale, "secrets_note")}</span>
						</div>
					</div>
				</Panel>

				<Panel
					title={t(locale, "governance_policies")}
					icon={<Shield size={14} />}
					tone="verifying"
					count={policies.length}
				>
					<div className="flex flex-col gap-3 text-[15px]">
						<div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
							<div className="flex flex-col gap-1 sm:col-span-1">
								<FieldLabel htmlFor="pol-scope">{t(locale, "policy_scope")}</FieldLabel>
								<SelectInput
									id="pol-scope"
									value={policyScope}
									onChange={(e) => setPolicyScope(e.target.value)}
									className="vf-mono"
								>
									<option value="global">global</option>
									<option value="project">project</option>
								</SelectInput>
							</div>
							<div className="flex flex-col gap-1 sm:col-span-2">
								<FieldLabel htmlFor="pol-name">{t(locale, "policy_name")}</FieldLabel>
								<TextInput
									id="pol-name"
									value={policyName}
									onChange={(e) => setPolicyName(e.target.value)}
								/>
							</div>
						</div>
						{policyScope === "project" && (projectsQ.data ?? []).length > 0 && (
							<div className="flex flex-col gap-1">
								<FieldLabel htmlFor="pol-project">{t(locale, "active_project")}</FieldLabel>
								<SelectInput
									id="pol-project"
									value={effectivePolicyTargetId}
									onChange={(e) => setPolicyTargetId(e.target.value)}
									className="vf-mono"
								>
									{(projectsQ.data ?? []).map((pr) => (
										<option key={pr.id} value={pr.id}>
											{pr.name}
										</option>
									))}
								</SelectInput>
							</div>
						)}
						<div className="flex items-end gap-2">
							<div className="flex flex-1 flex-col gap-1">
								<FieldLabel htmlFor="pol-mode">{t(locale, "autonomy_mode")}</FieldLabel>
								<SelectInput
									id="pol-mode"
									value={autonomyMode}
									onChange={(e) =>
										setAutonomyMode(e.target.value as "manual" | "supervised" | "auto_limited")
									}
									className="vf-mono"
								>
									<option value="supervised">supervised</option>
									<option value="manual">manual</option>
									<option value="auto_limited">auto_limited</option>
								</SelectInput>
							</div>
							{editingPolicyId && (
								<ActionButton
									onClick={() => {
										setEditingPolicyId("");
										setPolicyName("Default Supervised Policy");
										setPolicyScope("global");
										setAutonomyMode("supervised");
									}}
								>
									{t(locale, "new_policy")}
								</ActionButton>
							)}
							<ActionButton
								variant="primary"
								icon={<Save size={13} aria-hidden="true" />}
								loading={upsertPolicyMutation.isPending}
								disabled={!policyName.trim()}
								onClick={() => upsertPolicyMutation.mutate()}
							>
								{t(locale, "save")}
							</ActionButton>
						</div>

						{policies.length > 0 && (
							<ul className="flex flex-col gap-1.5 pt-1">
								{policies.map((p) => (
									<li key={p.id}>
										<button
											type="button"
											onClick={() => {
												setEditingPolicyId(p.id);
												setPolicyName(p.name);
												setPolicyScope(p.scope);
												setPolicyTargetId(p.target_id ?? "");
												setAutonomyMode(
													p.autonomy_mode as "manual" | "supervised" | "auto_limited",
												);
											}}
											className="vf-card vf-card-interactive flex w-full cursor-pointer items-center justify-between gap-2 px-3 py-2 text-left"
											style={{
												borderColor: editingPolicyId === p.id ? "var(--vf-accent)" : undefined,
											}}
										>
											<span className="truncate font-medium">
												<span className="vf-mono" style={{ color: "var(--vf-text-muted)" }}>
													[{p.scope}]
												</span>{" "}
												{p.name}
											</span>
											<StatusBadge status={p.autonomy_mode} />
										</button>
									</li>
								))}
							</ul>
						)}
					</div>
				</Panel>
			</div>

			<Panel
				title={t(locale, "immutable_audit")}
				icon={<FileCheck2 size={14} />}
				tone="accent"
				count={logs.length}
				noPadding
				actions={
					<div className="flex flex-wrap items-center gap-1.5">
						{selectedProjectId && (
							<ActionButton
								size="sm"
								variant={auditAllProjects ? "default" : "primary"}
								onClick={() => setAuditAllProjects((v) => !v)}
							>
								{auditAllProjects ? t(locale, "all_audit_logs") : t(locale, "project_audit_logs")}
							</ActionButton>
						)}
						<TextInput
							aria-label="Filter by actor"
							leadingIcon={<Search size={12} />}
							value={actorFilter}
							onChange={(e) => setActorFilter(e.target.value)}
							placeholder="actor..."
							className="w-32"
						/>
						<TextInput
							aria-label="Filter by action"
							leadingIcon={<Search size={12} />}
							value={actionFilter}
							onChange={(e) => setActionFilter(e.target.value)}
							placeholder="action..."
							className="w-32"
						/>
						<TextInput
							aria-label="Filter by run ID"
							leadingIcon={<Search size={12} />}
							value={runFilter}
							onChange={(e) => setRunFilter(e.target.value)}
							placeholder="run id..."
							className="w-32"
						/>
					</div>
				}
			>
				{logsQ.error && (
					<div className="p-4">
						<ErrorAlert
							message={logsQ.error.message}
							onRetry={() => void logsQ.refetch()}
							retryLabel={t(locale, "retry")}
						/>
					</div>
				)}
				{logsQ.isLoading ? (
					<div className="p-4">
						<Skeleton className="h-32 w-full" />
					</div>
				) : logs.length === 0 ? (
					<div className="p-4">
						<EmptyState icon={<FileCheck2 size={18} />} title={t(locale, "empty")} />
					</div>
				) : (
					<div className="overflow-x-auto">
						<table className="vf-table">
							<thead>
								<tr>
									<th>Time</th>
									<th>Actor</th>
									<th>Action</th>
									<th>Resource</th>
									<th>Decision</th>
									<th>Result</th>
									<th>Detail</th>
								</tr>
							</thead>
							<tbody>
								{logs.map((l) => (
									<tr key={l.id}>
										<td
											className="vf-mono vf-tabular whitespace-nowrap"
											style={{ color: "var(--vf-text-muted)" }}
										>
											{l.created_at.slice(11, 19)}
										</td>
										<td className="vf-mono">{l.actor}</td>
										<td className="vf-mono font-medium">{l.action}</td>
										<td className="vf-mono max-w-44 truncate" title={l.resource}>
											{l.resource}
										</td>
										<td>
											<StatusBadge status={l.policy_decision} />
										</td>
										<td>{l.result}</td>
										<td
											className="max-w-56 truncate"
											style={{ color: "var(--vf-text-muted)" }}
											title={l.detail}
										>
											{l.detail ?? "—"}
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
				)}
			</Panel>
		</div>
	);
}
