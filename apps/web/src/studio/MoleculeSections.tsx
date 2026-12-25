import {
	ActionButton,
	CapabilityCategoryIcon,
	getCapabilityCategoryTone,
	IconWell,
	PageHeader,
	Panel,
	StatCard,
	StatusBadge,
	toast,
} from "@vflow/ui";
import {
	Activity,
	AlertTriangle,
	Bot,
	FolderGit2,
	LayoutDashboard,
	Link2,
	Lock,
	ShieldAlert,
	ShieldCheck,
} from "lucide-react";
import { StudioSection, SubLabel } from "./StudioSection.js";
import type { SectionReview } from "./tokenPresets.js";

export function MoleculeSections({
	reviews,
	onChangeReview,
	onOpenModal,
	onOpenDrawer,
	onOpenPalette,
	onOpenDirModal,
	onOpenDeleteModal,
	onOpenCreateTaskModal,
	onOpenIntegrateModal,
}: {
	reviews: Record<string, SectionReview>;
	onChangeReview: (id: string, next: SectionReview) => void;
	onOpenModal: () => void;
	onOpenDrawer: () => void;
	onOpenPalette: () => void;
	onOpenDirModal: () => void;
	onOpenDeleteModal: () => void;
	onOpenCreateTaskModal: () => void;
	onOpenIntegrateModal: (withApprovedGate: boolean) => void;
}) {
	const getRev = (id: string): SectionReview => reviews[id] ?? { status: "pending", note: "" };

	return (
		<>
			<StudioSection
				id="molecules-surfaces"
				tier="molecules"
				title="10. PageHeader, StatCard, Panel & .vf-card"
				description="Contenedores estructurales, KPIs clicables y variantes de tarjeta (estática, interactiva y seleccionada)."
				sourceHint="packages/ui/src/components/Layout.tsx · Primitives.tsx"
				tokensUsed={[".vf-panel", ".vf-stat-card", ".vf-card", ".vf-card-interactive"]}
				review={getRev("molecules-surfaces")}
				onChangeReview={(next) => onChangeReview("molecules-surfaces", next)}
			>
				<div className="flex flex-col gap-4">
					<div>
						<SubLabel
							name="PageHeader"
							description="Encabezado de página con icono, título, badge de estado y acción principal"
						/>
						<PageHeader
							icon={<LayoutDashboard size={18} />}
							tone="accent"
							title="Vista de Ejemplo"
							subtitle="Subtítulo descriptivo con jerarquía limpia."
							badge={<StatusBadge status="running" />}
							actions={
								<ActionButton variant="primary" size="sm">
									Acción
								</ActionButton>
							}
						/>
					</div>

					<div>
						<SubLabel
							name="StatCard"
							description="Tarjetas KPI clicables, resaltadas o en estado de carga"
						/>
						<div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
							<StatCard
								label="Projects"
								value={4}
								hint="Manage Git repos"
								icon={<FolderGit2 size={15} />}
								tone="accent"
								onClick={() => toast.info("Click en StatCard Projects")}
							/>
							<StatCard
								label="Tasks"
								value={18}
								hint="Inspect runs"
								icon={<Activity size={15} />}
								tone="running"
							/>
							<StatCard
								label="Approvals"
								value={2}
								hint="Review required"
								icon={<ShieldAlert size={15} />}
								tone="approval"
								highlight
							/>
							<StatCard label="Loading" value={0} loading icon={<Bot size={15} />} tone="neutral" />
						</div>
					</div>

					<div>
						<SubLabel
							name=".vf-card"
							description="Variantes de tarjeta: estática, interactiva al hover y seleccionada"
						/>
						<div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
							<div className="vf-card p-3 text-sm">
								<div className="font-semibold">.vf-card (estática)</div>
								<div className="mt-1 text-xs" style={{ color: "var(--vf-text-muted)" }}>
									Superficie elevada + shadow-xs
								</div>
							</div>
							<div className="vf-card vf-card-interactive cursor-pointer p-3 text-sm">
								<div className="font-semibold">.vf-card-interactive</div>
								<div className="mt-1 text-xs" style={{ color: "var(--vf-text-muted)" }}>
									Hover eleva fondo y borde
								</div>
							</div>
							<div
								className="vf-card p-3 text-sm"
								style={{
									borderColor: "var(--vf-accent)",
									boxShadow: "0 0 0 1px var(--vf-accent-glow)",
								}}
							>
								<div className="font-semibold" style={{ color: "var(--vf-accent-fg)" }}>
									.vf-card (seleccionada)
								</div>
								<div className="mt-1 text-xs" style={{ color: "var(--vf-text-muted)" }}>
									Borde accent + glow
								</div>
							</div>
						</div>
					</div>
				</div>
			</StudioSection>

			<StudioSection
				id="molecules-overlays"
				tier="molecules"
				title="11. Overlays Genéricos, Modales de Dominio & Toasts"
				description="Primitivos Radix (ModalDialog, SlideDrawer, CommandPalette), 4 toasts y los 4 modales reales de la app."
				sourceHint="packages/ui/src/components/Overlays.tsx · CommandPalette.tsx · Toast.tsx · apps/web/src/components/*Modals.tsx"
				tokensUsed={["--vf-scrim", "--vf-shadow-lg", "--vf-border-strong"]}
				review={getRev("molecules-overlays")}
				onChangeReview={(next) => onChangeReview("molecules-overlays", next)}
			>
				<div className="flex flex-col gap-4">
					<div>
						<SubLabel
							name="Overlays genéricos & Toasts"
							description="Disparadores interactivos para ModalDialog, SlideDrawer, CommandPalette y 4 tipos de toast"
						/>
						<div className="flex flex-wrap gap-2">
							<ActionButton variant="primary" size="sm" onClick={onOpenModal}>
								ModalDialog
							</ActionButton>
							<ActionButton variant="amber" size="sm" onClick={onOpenDrawer}>
								SlideDrawer
							</ActionButton>
							<ActionButton size="sm" onClick={onOpenPalette}>
								CommandPalette (Ctrl+K)
							</ActionButton>
							<ActionButton
								size="sm"
								variant="success"
								onClick={() => toast.success("Toast de éxito")}
							>
								Toast Success
							</ActionButton>
							<ActionButton size="sm" onClick={() => toast.info("Toast informativo")}>
								Toast Info
							</ActionButton>
							<ActionButton
								size="sm"
								variant="amber"
								onClick={() => toast.warning("Toast de advertencia")}
							>
								Toast Warning
							</ActionButton>
							<ActionButton
								size="sm"
								variant="danger"
								onClick={() => toast.error("Toast de error")}
							>
								Toast Error
							</ActionButton>
						</div>
					</div>

					<div className="border-t pt-3" style={{ borderColor: "var(--vf-border-subtle)" }}>
						<SubLabel
							name="Modales reales de dominio"
							description="Instancias reales de la app (explorador de directorios, borrado, nueva tarea e integración)"
						/>
						<div className="flex flex-wrap items-center gap-2">
							<ActionButton size="sm" onClick={onOpenDirModal}>
								DirectoryExplorerModal
							</ActionButton>
							<ActionButton size="sm" variant="danger" onClick={onOpenDeleteModal}>
								DeleteProjectModal
							</ActionButton>
							<ActionButton size="sm" onClick={onOpenCreateTaskModal}>
								CreateTaskModal
							</ActionButton>
							<ActionButton size="sm" onClick={() => onOpenIntegrateModal(true)}>
								IntegrateRunModal (aprobado)
							</ActionButton>
							<ActionButton size="sm" variant="amber" onClick={() => onOpenIntegrateModal(false)}>
								IntegrateRunModal (sin gate)
							</ActionButton>
						</div>
					</div>
				</div>
			</StudioSection>

			<StudioSection
				id="molecules-data"
				tier="molecules"
				title="12. Tablas (.vf-table) & Banners / Callouts Semánticos"
				description="Tabla de Capability Hub / Audit Log y los 4 callouts contextuales usados en la app."
				sourceHint="packages/ui/src/tokens.css (.vf-table) · App.tsx · ProjectsView · SettingsAuditView · AgentsView"
				tokensUsed={[".vf-table", "--vf-approval-bg", "--vf-succeeded-bg", "--vf-failed-bg"]}
				review={getRev("molecules-data")}
				onChangeReview={(next) => onChangeReview("molecules-data", next)}
			>
				<div className="flex flex-col gap-4">
					<div>
						<SubLabel
							name="Panel + .vf-table"
							description="Tabla de datos para Capability Hub y registro de auditoría"
						/>
						<Panel noPadding>
							<div className="overflow-x-auto">
								<table className="vf-table">
									<thead>
										<tr>
											<th>Capability</th>
											<th>Category</th>
											<th>Trust</th>
											<th>SHA-256</th>
											<th className="text-right">Actions</th>
										</tr>
									</thead>
									<tbody>
										{[
											{
												name: "ui-ux-pro-max",
												cat: "skill",
												trust: "trusted",
												sha: "a9d000951acd",
											},
											{
												name: "fs-mcp-server",
												cat: "mcp",
												trust: "quarantined",
												sha: "7f41e82201bc",
											},
										].map((row) => (
											<tr key={row.name}>
												<td className="font-semibold">{row.name}</td>
												<td>
													<span className="vf-mono inline-flex items-center gap-1.5">
														<IconWell tone={getCapabilityCategoryTone(row.cat)} size="xs">
															<CapabilityCategoryIcon category={row.cat} size={11} />
														</IconWell>
														<span>{row.cat}</span>
													</span>
												</td>
												<td>
													<StatusBadge status={row.trust} />
												</td>
												<td className="vf-mono" style={{ color: "var(--vf-text-muted)" }}>
													{row.sha}
												</td>
												<td className="text-right">
													<div className="flex justify-end gap-1.5">
														<ActionButton size="sm" icon={<Link2 size={12} />}>
															Bind
														</ActionButton>
														<ActionButton
															size="sm"
															variant="primary"
															icon={<ShieldCheck size={12} />}
														>
															Trust
														</ActionButton>
													</div>
												</td>
											</tr>
										))}
									</tbody>
								</table>
							</div>
						</Panel>
					</div>

					<div>
						<SubLabel
							name="Banners & Callouts semánticos"
							description="Avisos contextuales de aprobación, seguridad offline, árbol Git sucio y salud de agente"
						/>
						<div className="grid grid-cols-1 gap-2.5 lg:grid-cols-2">
							<div
								className="flex flex-wrap items-center justify-between gap-2 rounded-md px-3.5 py-2 text-sm font-medium"
								style={{
									background: "var(--vf-approval-bg)",
									border: "1px solid var(--vf-approval-border)",
								}}
							>
								<div className="flex items-center gap-2.5">
									<IconWell tone="approval" size="sm">
										<ShieldAlert size={14} />
									</IconWell>
									<span className="vf-tabular">2 — Aprobaciones pendientes (App.tsx)</span>
								</div>
								<ActionButton variant="amber" size="sm">
									Revisar ahora
								</ActionButton>
							</div>

							<div
								className="flex items-start gap-2.5 rounded-md p-3 text-sm"
								style={{
									background: "var(--vf-succeeded-bg)",
									border: "1px solid var(--vf-succeeded-border)",
									color: "var(--vf-text-secondary)",
								}}
							>
								<Lock
									size={14}
									className="mt-0.5 shrink-0"
									style={{ color: "var(--vf-succeeded-fg)" }}
								/>
								<span>
									Callout de secretos offline: referencias env:// + libsecret (SettingsAuditView).
								</span>
							</div>

							<div
								className="rounded-md p-2.5 text-sm"
								style={{
									background: "var(--vf-approval-bg)",
									border: "1px solid var(--vf-approval-border)",
								}}
							>
								<div className="mb-1 flex items-center gap-1.5 font-semibold">
									<AlertTriangle size={13} style={{ color: "var(--vf-approval-fg)" }} />
									<span>Dirty Working Tree Guard (ProjectsView)</span>
								</div>
								<div className="vf-mono text-xs">M packages/ui/src/tokens.css</div>
							</div>

							<div
								className="vf-mono flex items-start gap-2 rounded-md px-2.5 py-2 text-xs"
								style={{
									background: "var(--vf-failed-bg)",
									border: "1px solid var(--vf-failed-border)",
									color: "var(--vf-failed-fg)",
								}}
							>
								<AlertTriangle size={13} className="mt-0.5 shrink-0" />
								<span>Health detail (AgentsView): OPENAI_API_KEY env:// reference not set.</span>
							</div>
						</div>
					</div>
				</div>
			</StudioSection>
		</>
	);
}
