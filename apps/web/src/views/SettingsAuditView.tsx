import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
	ActionButton,
	EmptyState,
	ErrorAlert,
	FieldLabel,
	Panel,
	Skeleton,
	StatusBadge,
	TextInput,
	t,
	toast,
} from "@vflow/ui";
import { useState } from "react";
import { apiClient, useAppStore } from "../store/appStore.js";

export function SettingsAuditView() {
	const qc = useQueryClient();
	const { locale, theme, selectedProjectId, toggleTheme, toggleLocale } = useAppStore();
	const [actorFilter, setActorFilter] = useState("");
	const [actionFilter, setActionFilter] = useState("");
	const [runFilter, setRunFilter] = useState("");

	const [policyName, setPolicyName] = useState("Default Supervised Policy");
	const [policyScope, setPolicyScope] = useState("global");
	const [autonomyMode, setAutonomyMode] = useState<"manual" | "supervised" | "auto_limited">(
		"supervised",
	);

	const logsQ = useQuery({
		queryKey: ["audit", selectedProjectId, actorFilter, actionFilter, runFilter],
		queryFn: () =>
			apiClient.listAuditLogs(selectedProjectId || undefined, 100, {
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
				name: policyName.trim(),
				scope: policyScope,
				autonomy_mode: autonomyMode,
				target_id: policyScope === "project" ? selectedProjectId || undefined : undefined,
			}),
		onSuccess: () => {
			toast.success(t(locale, "policy_saved"));
			void qc.invalidateQueries({ queryKey: ["policies"] });
			void qc.invalidateQueries({ queryKey: ["audit"] });
		},
		onError: (err) => toast.error(err instanceof Error ? err.message : "Policy save failed"),
	});

	const logs = logsQ.data ?? [];
	const policies = policiesQ.data ?? [];

	return (
		<div className="flex flex-col gap-4">
			<h1 className="text-lg font-semibold tracking-tight">{t(locale, "nav_settings")}</h1>

			<div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
				<Panel title={t(locale, "prefs_security")}>
					<div className="flex flex-col gap-3 text-xs">
						<div className="flex items-center justify-between">
							<span>
								{t(locale, "toggle_theme")} ({theme})
							</span>
							<ActionButton onClick={toggleTheme}>{t(locale, "toggle_theme")}</ActionButton>
						</div>
						<div className="flex items-center justify-between">
							<span>Language ({locale})</span>
							<ActionButton onClick={toggleLocale}>{t(locale, "toggle_lang")}</ActionButton>
						</div>
						<div
							className="rounded-md p-2.5"
							style={{
								background: "var(--vf-surface-elevated)",
								border: "1px solid var(--vf-border)",
								color: "var(--vf-text-muted)",
							}}
						>
							{t(locale, "secrets_note")}
						</div>
					</div>
				</Panel>

				<Panel title={`${t(locale, "governance_policies")} (${policies.length})`}>
					<div className="flex flex-col gap-3 text-xs">
						<div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
							<div className="flex flex-col gap-1 sm:col-span-1">
								<FieldLabel htmlFor="pol-scope">{t(locale, "policy_scope")}</FieldLabel>
								<select
									id="pol-scope"
									value={policyScope}
									onChange={(e) => setPolicyScope(e.target.value)}
									className="vf-mono rounded-md px-2 py-1.5 text-xs"
									style={{
										background: "var(--vf-surface-elevated)",
										border: "1px solid var(--vf-border)",
										color: "var(--vf-text)",
									}}
								>
									<option value="global">global</option>
									<option value="project">project</option>
								</select>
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
						<div className="flex items-end gap-2">
							<div className="flex flex-1 flex-col gap-1">
								<FieldLabel htmlFor="pol-mode">{t(locale, "autonomy_mode")}</FieldLabel>
								<select
									id="pol-mode"
									value={autonomyMode}
									onChange={(e) =>
										setAutonomyMode(e.target.value as "manual" | "supervised" | "auto_limited")
									}
									className="vf-mono rounded-md px-2 py-1.5 text-xs"
									style={{
										background: "var(--vf-surface-elevated)",
										border: "1px solid var(--vf-border)",
										color: "var(--vf-text)",
									}}
								>
									<option value="supervised">supervised</option>
									<option value="manual">manual</option>
									<option value="auto_limited">auto_limited</option>
								</select>
							</div>
							<ActionButton
								variant="primary"
								loading={upsertPolicyMutation.isPending}
								disabled={!policyName.trim()}
								onClick={() => upsertPolicyMutation.mutate()}
							>
								{t(locale, "save")}
							</ActionButton>
						</div>

						{policies.length > 0 && (
							<ul className="flex flex-col gap-1 pt-1">
								{policies.map((p) => (
									<li
										key={p.id}
										className="flex items-center justify-between gap-2 rounded px-2.5 py-1.5"
										style={{ background: "var(--vf-surface-elevated)" }}
									>
										<span className="truncate font-medium">
											[{p.scope}] {p.name}
										</span>
										<StatusBadge status={p.autonomy_mode} />
									</li>
								))}
							</ul>
						)}
					</div>
				</Panel>
			</div>

			<Panel
				title={t(locale, "immutable_audit")}
				actions={
					<div className="flex flex-wrap gap-1.5">
						<TextInput
							aria-label="Filter by actor"
							value={actorFilter}
							onChange={(e) => setActorFilter(e.target.value)}
							placeholder="actor..."
							className="w-32"
						/>
						<TextInput
							aria-label="Filter by action"
							value={actionFilter}
							onChange={(e) => setActionFilter(e.target.value)}
							placeholder="action..."
							className="w-32"
						/>
						<TextInput
							aria-label="Filter by run ID"
							value={runFilter}
							onChange={(e) => setRunFilter(e.target.value)}
							placeholder="run id..."
							className="w-32"
						/>
					</div>
				}
			>
				{logsQ.error && (
					<ErrorAlert
						message={logsQ.error.message}
						onRetry={() => void logsQ.refetch()}
						retryLabel={t(locale, "retry")}
					/>
				)}
				{logsQ.isLoading ? (
					<Skeleton className="h-32 w-full" />
				) : logs.length === 0 ? (
					<EmptyState title={t(locale, "empty")} />
				) : (
					<div className="overflow-x-auto">
						<table className="w-full text-left text-xs">
							<thead style={{ color: "var(--vf-text-muted)" }}>
								<tr>
									<th className="py-2 pr-3">Time</th>
									<th className="pr-3">Actor</th>
									<th className="pr-3">Action</th>
									<th className="pr-3">Resource</th>
									<th className="pr-3">Decision</th>
									<th className="pr-3">Result</th>
									<th>Detail</th>
								</tr>
							</thead>
							<tbody>
								{logs.map((l) => (
									<tr key={l.id} style={{ borderTop: "1px solid var(--vf-border)" }}>
										<td
											className="vf-mono vf-tabular py-1.5 pr-3 whitespace-nowrap"
											style={{ color: "var(--vf-text-muted)" }}
										>
											{l.created_at.slice(11, 19)}
										</td>
										<td className="vf-mono pr-3">{l.actor}</td>
										<td className="vf-mono pr-3">{l.action}</td>
										<td className="vf-mono max-w-44 truncate pr-3" title={l.resource}>
											{l.resource}
										</td>
										<td className="pr-3">
											<StatusBadge status={l.policy_decision} />
										</td>
										<td className="pr-3">{l.result}</td>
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
