import { ActionButton, AgentAdapterIcon, IconWell, Panel, StatusBadge } from "@vflow/ui";
import {
	AlertTriangle,
	Coins,
	Cpu,
	FolderGit2,
	GitBranch,
	GitCommitHorizontal,
	HeartPulse,
	Layers,
	Play,
	ScanSearch,
	SlidersHorizontal,
	Sparkles,
	Terminal,
	Trash2,
	Wifi,
	WifiOff,
} from "lucide-react";
import { StudioSection, SubLabel } from "./StudioSection.js";
import { MOCK_AGENTS, MOCK_APPROVALS, MOCK_PROJECTS } from "./studioFixtures.js";
import type { SectionReview } from "./tokenPresets.js";

export function CompositeSections({
	reviews,
	onChangeReview,
}: {
	reviews: Record<string, SectionReview>;
	onChangeReview: (id: string, next: SectionReview) => void;
}) {
	const getRev = (id: string): SectionReview => reviews[id] ?? { status: "pending", note: "" };
	const healthyAgent = MOCK_AGENTS[0];
	const degradedAgent = MOCK_AGENTS[2];
	const project = MOCK_PROJECTS[0];
	const pendingApproval = MOCK_APPROVALS[0];

	return (
		<StudioSection
			id="composites-views"
			tier="composites"
			title="16. Tarjetas Compuestas de las 7 Vistas"
			description="Patrones reales de dominio que combinan múltiples moléculas y átomos en AgentsView, ProjectsView, TasksMonitorView, OverviewView y SettingsAuditView."
			sourceHint="apps/web/src/views/{AgentsView,ProjectsView,TasksMonitorView,OverviewView,SettingsAuditView}.tsx"
			tokensUsed={[".vf-panel", ".vf-card", ".vf-mono", ".vf-tabular", "StatusBadge", "IconWell"]}
			review={getRev("composites-views")}
			onChangeReview={(next) => onChangeReview("composites-views", next)}
		>
			<div className="flex flex-col gap-5">
				<div>
					<SubLabel
						name="Agent Cards (AgentsView)"
						description="Tarjetas de agente con estado saludable vs degradado, ruta del binario, red y capacidades"
					/>
					<div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
						{/* 1. Agent Cards (AgentsView) */}
						{[healthyAgent, degradedAgent].map((a) => {
							if (!a) return null;
							const st = a.available && a.healthy ? "succeeded" : "interrupted";
							const stLabel = a.available && a.healthy ? "healthy" : "degraded";
							return (
								<Panel
									key={a.id}
									title={a.name}
									description={`${a.adapter_type} · ${a.version ?? "not detected"}`}
									icon={<AgentAdapterIcon adapterType={a.adapter_type} size={14} />}
									tone={st}
									actions={<StatusBadge status={st} label={stLabel} />}
								>
									<div className="flex flex-col gap-2.5 text-sm">
										{a.binary_path && (
											<div
												className="vf-mono flex items-center gap-1.5 rounded px-2 py-1 text-xs"
												style={{
													background: "var(--vf-surface-elevated)",
													border: "1px solid var(--vf-border-subtle)",
												}}
											>
												<Terminal size={11} style={{ color: "var(--vf-text-muted)" }} />
												<span className="truncate">{a.binary_path}</span>
											</div>
										)}
										{a.health_detail && !a.healthy && (
											<div
												className="vf-mono flex items-start gap-2 rounded-md px-2.5 py-2 text-xs"
												style={{
													background: "var(--vf-failed-bg)",
													border: "1px solid var(--vf-failed-border)",
													color: "var(--vf-failed-fg)",
												}}
											>
												<AlertTriangle size={13} className="mt-0.5 shrink-0" />
												<span>{a.health_detail}</span>
											</div>
										)}
										<div
											className="flex items-center gap-1.5 text-xs"
											style={{ color: "var(--vf-text-muted)" }}
										>
											{a.network_required ? (
												<Wifi size={12} style={{ color: "var(--vf-approval)" }} />
											) : (
												<WifiOff size={12} style={{ color: "var(--vf-succeeded)" }} />
											)}
											<span>Network: {a.network_required ? "required" : "offline"}</span>
										</div>
										<div className="vf-mono flex flex-wrap gap-1">
											{(a.capabilities ?? []).map((cap) => (
												<span
													key={cap}
													className="rounded px-1.5 py-0.5 text-xs"
													style={{
														background: "var(--vf-surface-elevated)",
														border: "1px solid var(--vf-border)",
														color: "var(--vf-text-secondary)",
													}}
												>
													{cap}
												</span>
											))}
										</div>
										<div className="flex gap-1.5 pt-1">
											<ActionButton size="sm" icon={<HeartPulse size={13} />}>
												Health check
											</ActionButton>
											<ActionButton size="sm" icon={<SlidersHorizontal size={13} />}>
												Configure
											</ActionButton>
										</div>
									</div>
								</Panel>
							);
						})}
					</div>
				</div>

				<div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
					<div>
						<SubLabel
							name="Project & Workspace Git Card (ProjectsView)"
							description="Repositorio registrado con rama, estado Git, hash de commit y stack detectado"
						/>
						{/* 2. Project & Workspace Git Card (ProjectsView) */}
						{project && (
							<div className="vf-card flex flex-col gap-3 p-3 text-sm">
								<div className="flex items-center justify-between gap-2">
									<div className="flex min-w-0 items-center gap-2.5">
										<IconWell tone="accent" size="sm">
											<FolderGit2 size={14} />
										</IconWell>
										<div className="min-w-0">
											<div className="truncate font-semibold">{project.name}</div>
											<div
												className="vf-mono truncate text-xs"
												style={{ color: "var(--vf-text-muted)" }}
											>
												{project.repo_path}
											</div>
										</div>
									</div>
									<div className="flex shrink-0 gap-1.5">
										<ActionButton size="sm" icon={<ScanSearch size={13} />}>
											Scan
										</ActionButton>
										<ActionButton size="sm" variant="danger" ariaLabel="Eliminar proyecto">
											<Trash2 size={13} />
										</ActionButton>
									</div>
								</div>
								<div className="flex flex-wrap items-center gap-2">
									<span
										className="vf-mono inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold"
										style={{
											background: "var(--vf-surface)",
											border: "1px solid var(--vf-border)",
										}}
									>
										<GitBranch size={12} style={{ color: "var(--vf-accent)" }} />
										<span>{project.default_branch}</span>
									</span>
									<StatusBadge status="clean" />
									<span
										className="vf-mono inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs"
										style={{
											background: "var(--vf-surface)",
											border: "1px solid var(--vf-border-subtle)",
											color: "var(--vf-text-muted)",
										}}
									>
										<GitCommitHorizontal size={12} />
										<span>a41c9f02</span>
									</span>
									<span
										className="inline-flex items-center gap-1 text-xs"
										style={{ color: "var(--vf-text-muted)" }}
									>
										<Layers size={12} />
										{(project.detected_stack ?? []).map((tech) => (
											<span
												key={tech}
												className="vf-mono rounded px-1.5 py-0.5 text-xs"
												style={{
													background: "var(--vf-accent-bg)",
													border: "1px solid var(--vf-accent-border)",
													color: "var(--vf-accent-fg)",
												}}
											>
												{tech}
											</span>
										))}
									</span>
								</div>
							</div>
						)}
					</div>

					<div>
						<SubLabel
							name="Task & Run Queue Cards (TasksMonitorView)"
							description="Tarjeta de ejecución activa (run) y tarjeta de tarea lista (task)"
						/>
						{/* 3. Task & Run Queue Cards (TasksMonitorView) */}
						<div className="flex flex-col gap-2.5">
							<div
								className="vf-card flex flex-col gap-1.5 p-2.5 text-sm"
								style={{
									borderColor: "var(--vf-accent)",
									boxShadow: "0 0 0 1px var(--vf-accent-glow)",
								}}
							>
								<div className="flex items-center justify-between gap-2">
									<span className="vf-mono flex items-center gap-1.5 font-medium">
										<IconWell tone="accent" size="xs">
											<AgentAdapterIcon adapterType="claude" size={11} />
										</IconWell>
										<span>run-7f31 (claude)</span>
									</span>
									<StatusBadge status="running" />
								</div>
								<div
									className="vf-mono vf-tabular flex flex-wrap gap-3 text-xs"
									style={{ color: "var(--vf-text-muted)" }}
								>
									<span>#2</span>
									<span className="inline-flex items-center gap-1">
										<Cpu size={11} /> 1,248 tok
									</span>
									<span className="inline-flex items-center gap-1">
										<Coins size={11} /> $0.0142
									</span>
								</div>
							</div>

							<div className="vf-card flex flex-col gap-2 p-2.5 text-sm">
								<div className="flex items-center justify-between gap-2">
									<span className="truncate font-medium">Implement semantic token catalog</span>
									<StatusBadge status="ready" />
								</div>
								<div className="flex gap-1.5">
									<ActionButton size="sm" variant="primary" icon={<Play size={12} />}>
										Run
									</ActionButton>
									<ActionButton size="sm" icon={<Sparkles size={12} />}>
										Plan with Agent
									</ActionButton>
								</div>
							</div>
						</div>
					</div>
				</div>

				<div>
					<SubLabel
						name="Pending Approval Item (OverviewView & SettingsAuditView)"
						description="Elemento interactivo de gate humano con riesgo, modo de política y acción rápida"
					/>
					{/* 4. Pending Approval Item & Policy Item (OverviewView & SettingsAuditView) */}
					{pendingApproval && (
						<div className="vf-card vf-card-interactive flex items-center justify-between gap-3 p-2.5 text-sm">
							<div className="min-w-0">
								<div className="flex items-center gap-2">
									<StatusBadge status="needs_approval" />
									<span className="vf-mono font-medium">{pendingApproval.gate_type}</span>
									<StatusBadge status="supervised" />
								</div>
								<div className="mt-1 truncate" style={{ color: "var(--vf-text-secondary)" }}>
									{pendingApproval.reason}
								</div>
							</div>
							<ActionButton variant="amber" size="sm">
								Revisar ahora
							</ActionButton>
						</div>
					)}
				</div>
			</div>
		</StudioSection>
	);
}
