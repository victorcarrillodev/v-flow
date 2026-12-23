import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ActionButton, Panel, StatusBadge, t } from "@vflow/ui";
import { apiClient, useAppStore } from "../store/appStore.js";

export function AgentsView() {
	const qc = useQueryClient();
	const { locale } = useAppStore();
	const { data: agents = [] } = useQuery({
		queryKey: ["agents"],
		queryFn: () => apiClient.listAgents(),
	});

	const detectMutation = useMutation({
		mutationFn: () => apiClient.detectAgents(),
		onSuccess: () => void qc.invalidateQueries({ queryKey: ["agents"] }),
	});

	const healthMutation = useMutation({
		mutationFn: (id: string) => apiClient.checkAgentHealth(id),
	});

	return (
		<div className="flex flex-col gap-4">
			<div className="flex items-center justify-between">
				<h1 className="text-lg font-semibold">{t(locale, "nav_agents")}</h1>
				<ActionButton variant="primary" onClick={() => detectMutation.mutate()}>
					{t(locale, "detect_agents")}
				</ActionButton>
			</div>

			<div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
				{agents.map((a) => (
					<Panel
						key={a.id}
						title={a.name}
						actions={<StatusBadge status={a.available ? "succeeded" : "blocked"} />}
					>
						<div className="flex flex-col gap-2 text-xs">
							<div className="vf-mono" style={{ color: "var(--vf-text-muted)" }}>
								{a.adapter_type} · {a.version || "not detected"}
							</div>
							<div>Network required: {a.network_required ? "yes" : "no (offline)"}</div>
							<div className="vf-mono flex flex-wrap gap-1">
								{(a.capabilities ?? []).map((cap) => (
									<span
										key={cap}
										className="rounded px-1.5 py-0.5"
										style={{
											background: "var(--vf-surface-elevated)",
											border: "1px solid var(--vf-border)",
										}}
									>
										{cap}
									</span>
								))}
							</div>
							<div className="pt-1">
								<ActionButton onClick={() => healthMutation.mutate(a.id)}>
									Health check
								</ActionButton>
							</div>
						</div>
					</Panel>
				))}
			</div>
		</div>
	);
}
