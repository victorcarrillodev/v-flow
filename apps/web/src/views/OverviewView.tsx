import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ActionButton, Panel, StatusBadge, t } from "@vflow/ui";
import { apiClient, useAppStore } from "../store/appStore.js";

export function OverviewView() {
	const qc = useQueryClient();
	const { locale, liveEvents, setSection } = useAppStore();

	const { data: projects = [] } = useQuery({
		queryKey: ["projects"],
		queryFn: () => apiClient.listProjects(),
	});
	const { data: tasks = [] } = useQuery({
		queryKey: ["tasks"],
		queryFn: () => apiClient.listTasks(),
	});
	const { data: agents = [] } = useQuery({
		queryKey: ["agents"],
		queryFn: () => apiClient.listAgents(),
	});
	const { data: approvals = [] } = useQuery({
		queryKey: ["approvals", "pending"],
		queryFn: () => apiClient.listApprovals("pending"),
	});

	const decideMutation = useMutation({
		mutationFn: ({ id, decision }: { id: string; decision: "approved" | "rejected" }) =>
			apiClient.decideApproval(id, { decision, actor: "desktop:local" }),
		onSuccess: () => void qc.invalidateQueries(),
	});

	return (
		<div className="flex flex-col gap-4">
			<h1 className="text-lg font-semibold">{t(locale, "nav_overview")}</h1>

			<div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
				<KpiCard label="Projects" value={projects.length} />
				<KpiCard label="Tasks" value={tasks.length} />
				<KpiCard label="Available agents" value={agents.filter((a) => a.available).length} />
				<KpiCard
					label="Pending approvals"
					value={approvals.length}
					highlight={approvals.length > 0}
				/>
			</div>

			<div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
				<Panel
					title="Pending Approval Gates"
					actions={
						<ActionButton onClick={() => setSection("capabilities")}>Capability Hub</ActionButton>
					}
				>
					{approvals.length === 0 ? (
						<p className="text-xs" style={{ color: "var(--vf-text-muted)" }}>
							{t(locale, "empty")}
						</p>
					) : (
						<ul className="flex flex-col gap-2">
							{approvals.map((app) => (
								<li
									key={app.id}
									className="flex items-center justify-between gap-3 rounded p-2.5"
									style={{
										background: "var(--vf-surface-elevated)",
										border: "1px solid var(--vf-border)",
									}}
								>
									<div className="min-w-0">
										<div className="flex items-center gap-2">
											<StatusBadge status="needs_approval" />
											<span className="vf-mono text-xs">{app.gate_type}</span>
										</div>
										<div className="mt-1 truncate text-xs">{app.reason}</div>
									</div>
									<div className="flex shrink-0 gap-1.5">
										<ActionButton
											variant="primary"
											onClick={() => decideMutation.mutate({ id: app.id, decision: "approved" })}
										>
											{t(locale, "approve")}
										</ActionButton>
										<ActionButton
											variant="danger"
											onClick={() => decideMutation.mutate({ id: app.id, decision: "rejected" })}
										>
											{t(locale, "reject")}
										</ActionButton>
									</div>
								</li>
							))}
						</ul>
					)}
				</Panel>

				<Panel title="Recent Live Events">
					{liveEvents.length === 0 ? (
						<p className="text-xs" style={{ color: "var(--vf-text-muted)" }}>
							{t(locale, "empty")}
						</p>
					) : (
						<ul className="vf-mono flex max-h-64 flex-col gap-1.5 overflow-auto text-xs">
							{liveEvents.slice(0, 20).map((evt) => (
								<li
									key={evt.id}
									className="flex items-center justify-between rounded px-2 py-1"
									style={{ background: "var(--vf-surface-elevated)" }}
								>
									<span>
										#{evt.seq} {evt.type}
									</span>
									<span style={{ color: "var(--vf-text-muted)" }}>{evt.actor}</span>
								</li>
							))}
						</ul>
					)}
				</Panel>
			</div>
		</div>
	);
}

function KpiCard({
	label,
	value,
	highlight,
}: {
	label: string;
	value: number;
	highlight?: boolean;
}) {
	return (
		<div
			className="rounded-md p-3.5"
			style={{
				background: "var(--vf-surface)",
				border: `1px solid ${highlight ? "var(--vf-approval)" : "var(--vf-border)"}`,
			}}
		>
			<div className="text-xs" style={{ color: "var(--vf-text-muted)" }}>
				{label}
			</div>
			<div className="mt-1 text-2xl font-bold">{value}</div>
		</div>
	);
}
