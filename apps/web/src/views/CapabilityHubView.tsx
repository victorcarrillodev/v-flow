import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ActionButton, Panel, StatusBadge, t } from "@vflow/ui";
import { useState } from "react";
import { apiClient, useAppStore } from "../store/appStore.js";

const CATEGORIES = ["all", "skill", "project_skill", "hook", "mcp", "rule", "tool", "extension"];

export function CapabilityHubView() {
	const qc = useQueryClient();
	const { locale } = useAppStore();
	const [cat, setCat] = useState("all");

	const { data: caps = [] } = useQuery({
		queryKey: ["capabilities"],
		queryFn: () => apiClient.listCapabilities(),
	});

	const trustMutation = useMutation({
		mutationFn: ({ id, status }: { id: string; status: "trusted" | "blocked" }) =>
			apiClient.trustCapability(id, { trust_status: status, actor: "desktop:local" }),
		onSuccess: () => void qc.invalidateQueries(),
	});

	const filtered = cat === "all" ? caps : caps.filter((c) => c.category === cat);

	return (
		<div className="flex flex-col gap-4">
			<h1 className="text-lg font-semibold">{t(locale, "nav_capabilities")}</h1>

			<div className="flex flex-wrap gap-1.5">
				{CATEGORIES.map((c) => (
					<ActionButton
						key={c}
						variant={cat === c ? "primary" : "default"}
						onClick={() => setCat(c)}
					>
						{c}
					</ActionButton>
				))}
			</div>

			<Panel title={`Capabilities (${filtered.length})`}>
				{filtered.length === 0 ? (
					<p className="text-xs" style={{ color: "var(--vf-text-muted)" }}>
						{t(locale, "empty")}
					</p>
				) : (
					<div className="overflow-x-auto">
						<table className="w-full text-left text-xs">
							<thead style={{ color: "var(--vf-text-muted)" }}>
								<tr>
									<th className="py-2">Name</th>
									<th>Category</th>
									<th>Ecosystem</th>
									<th>Trust</th>
									<th>SHA-256</th>
									<th className="text-right">Actions</th>
								</tr>
							</thead>
							<tbody>
								{filtered.map((cap) => (
									<tr key={cap.id} style={{ borderTop: "1px solid var(--vf-border)" }}>
										<td className="py-2 font-medium">{cap.name}</td>
										<td className="vf-mono">{cap.category}</td>
										<td className="vf-mono">{cap.ecosystem}</td>
										<td>
											<StatusBadge status={cap.trust_status} />
										</td>
										<td className="vf-mono" style={{ color: "var(--vf-text-muted)" }}>
											{cap.content_sha256.slice(0, 12)}
											{cap.previous_sha256 && (
												<span style={{ color: "var(--vf-approval)" }}>
													{" "}
													(was {cap.previous_sha256.slice(0, 8)})
												</span>
											)}
										</td>
										<td className="py-2 text-right">
											<div className="flex justify-end gap-1.5">
												<ActionButton
													variant="primary"
													onClick={() => trustMutation.mutate({ id: cap.id, status: "trusted" })}
												>
													{t(locale, "trust")}
												</ActionButton>
												<ActionButton
													variant="danger"
													onClick={() => trustMutation.mutate({ id: cap.id, status: "blocked" })}
												>
													{t(locale, "block")}
												</ActionButton>
											</div>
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
