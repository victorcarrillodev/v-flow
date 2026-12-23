import { useQuery } from "@tanstack/react-query";
import { ActionButton, Panel, StatusBadge, t } from "@vflow/ui";
import { useState } from "react";
import { apiClient, useAppStore } from "../store/appStore.js";

export function SettingsAuditView() {
	const { locale, theme, toggleTheme, toggleLocale } = useAppStore();
	const [query, setQuery] = useState("");

	const { data: logs = [] } = useQuery({
		queryKey: ["audit"],
		queryFn: () => apiClient.listAuditLogs(undefined, 100),
	});
	const { data: policies = [] } = useQuery({
		queryKey: ["policies"],
		queryFn: () => apiClient.listPolicies(),
	});

	const filteredLogs = logs.filter((l) =>
		`${l.actor} ${l.action} ${l.resource} ${l.detail ?? ""}`
			.toLowerCase()
			.includes(query.toLowerCase()),
	);

	return (
		<div className="flex flex-col gap-4">
			<h1 className="text-lg font-semibold">{t(locale, "nav_settings")}</h1>

			<div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
				<Panel title="Preferences & Security">
					<div className="flex flex-col gap-2 text-xs">
						<div className="flex items-center justify-between">
							<span>Theme ({theme})</span>
							<ActionButton onClick={toggleTheme}>{t(locale, "toggle_theme")}</ActionButton>
						</div>
						<div className="flex items-center justify-between">
							<span>Language ({locale})</span>
							<ActionButton onClick={toggleLocale}>{t(locale, "toggle_lang")}</ActionButton>
						</div>
						<div className="pt-2" style={{ color: "var(--vf-text-muted)" }}>
							Secrets are stored strictly via <span className="vf-mono">env://</span> or OS{" "}
							<span className="vf-mono">libsecret</span> (never plaintext in SQLite).
						</div>
					</div>
				</Panel>

				<Panel title={`Governance Policies (${policies.length})`}>
					<p className="text-xs" style={{ color: "var(--vf-text-muted)" }}>
						Default mode: <span className="vf-mono">supervised</span> (5 mandatory human approval
						gates enabled).
					</p>
				</Panel>
			</div>

			<Panel
				title="Immutable Audit Trail"
				actions={
					<input
						value={query}
						onChange={(e) => setQuery(e.target.value)}
						placeholder="Search audit log..."
						className="rounded px-2.5 py-1 text-xs outline-none"
						style={{
							background: "var(--vf-surface-elevated)",
							border: "1px solid var(--vf-border)",
						}}
					/>
				}
			>
				{filteredLogs.length === 0 ? (
					<p className="text-xs" style={{ color: "var(--vf-text-muted)" }}>
						{t(locale, "empty")}
					</p>
				) : (
					<div className="overflow-x-auto">
						<table className="w-full text-left text-xs">
							<thead style={{ color: "var(--vf-text-muted)" }}>
								<tr>
									<th className="py-2">Actor</th>
									<th>Action</th>
									<th>Resource</th>
									<th>Decision</th>
									<th>Result</th>
								</tr>
							</thead>
							<tbody>
								{filteredLogs.map((l) => (
									<tr key={l.id} style={{ borderTop: "1px solid var(--vf-border)" }}>
										<td className="vf-mono py-1.5">{l.actor}</td>
										<td className="vf-mono">{l.action}</td>
										<td className="vf-mono">{l.resource}</td>
										<td>
											<StatusBadge status={l.policy_decision} />
										</td>
										<td>{l.result}</td>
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
