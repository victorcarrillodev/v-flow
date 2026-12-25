import {
	ActionButton,
	AgentAdapterIcon,
	CapabilityCategoryIcon,
	EmptyState,
	ErrorAlert,
	FieldLabel,
	getCapabilityCategoryTone,
	getWorkflowNodeTone,
	IconWell,
	Kbd,
	type Locale,
	SelectInput,
	SimpleTooltip,
	Skeleton,
	StatusBadge,
	StatusIcon,
	TextArea,
	TextInput,
	toast,
	tStatus,
	WorkflowNodeIcon,
} from "@vflow/ui";
import { NODE_CATALOG } from "@vflow/workflow-schema";
import {
	Check,
	GitBranch,
	GitCommitHorizontal,
	PanelLeft,
	Plus,
	Radar,
	Radio,
	Search,
	ShieldCheck,
	Sparkles,
	Trash2,
} from "lucide-react";
import { StudioSection, SubLabel } from "./StudioSection.js";
import type { SectionReview } from "./tokenPresets.js";

const CAP_CATEGORIES = [
	"all",
	"skill",
	"project_skill",
	"hook",
	"mcp",
	"rule",
	"tool",
	"extension",
];

const AGENT_TYPES = [
	"claude",
	"codex",
	"gemini",
	"opencode",
	"antigravity",
	"aider",
	"cursor",
	"copilot",
	"qwen",
	"generic-cli",
	"mock",
];

const ALL_STATUSES = [
	"running",
	"verifying",
	"needs_approval",
	"pending",
	"partial",
	"dirty",
	"succeeded",
	"trusted",
	"approved",
	"passed",
	"healthy",
	"clean",
	"failed",
	"quarantined",
	"rejected",
	"unhealthy",
	"interrupted",
	"blocked",
	"paused",
	"cancelled",
	"draft",
	"planned",
	"ready",
	"supervised",
	"manual",
	"auto_limited",
];

export function AtomSections({
	locale,
	reviews,
	onChangeReview,
}: {
	locale: Locale;
	reviews: Record<string, SectionReview>;
	onChangeReview: (id: string, next: SectionReview) => void;
}) {
	const getRev = (id: string): SectionReview => reviews[id] ?? { status: "pending", note: "" };

	return (
		<>
			<StudioSection
				id="atoms-icons"
				tier="atoms"
				title="5. Iconografía Semántica & IconWell"
				description="Contenedor IconWell (xs/sm/md/lg), 10 nodos Workflow, 8 categorías Capability Hub y 11 adaptadores."
				sourceHint="packages/ui/src/components/Icons.tsx"
				tokensUsed={["--vf-<tone>-bg", "--vf-<tone>-border", "--vf-<tone>-fg"]}
				review={getRev("atoms-icons")}
				onChangeReview={(next) => onChangeReview("atoms-icons", next)}
			>
				<div className="flex flex-col gap-4">
					<div>
						<SubLabel
							name="IconWell"
							description="Contenedor cuadrado redondeado para iconos semánticos (xs 20px · sm 24px · md 32px · lg 40px)"
						/>
						<div className="flex flex-wrap items-center gap-2">
							{(["xs", "sm", "md", "lg"] as const).map((sz) => (
								<IconWell key={sz} tone="accent" size={sz}>
									<Sparkles size={sz === "xs" ? 11 : sz === "sm" ? 13 : sz === "md" ? 15 : 18} />
								</IconWell>
							))}
						</div>
					</div>

					<div>
						<SubLabel
							name="WorkflowNodeIcon"
							description="10 iconos para cada tipo de nodo en el Workflow Designer"
						/>
						<div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
							{NODE_CATALOG.map((entry) => (
								<div
									key={entry.type}
									className="vf-card flex items-center gap-2 px-2.5 py-2 text-sm"
								>
									<IconWell tone={getWorkflowNodeTone(entry.type)} size="sm">
										<WorkflowNodeIcon type={entry.type} size={13} />
									</IconWell>
									<span className="truncate font-medium">{entry.label}</span>
								</div>
							))}
						</div>
					</div>

					<div>
						<SubLabel
							name="CapabilityCategoryIcon"
							description="8 iconos de categorías del Capability Hub (skills, hooks, MCP, reglas, tools)"
						/>
						<div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
							{CAP_CATEGORIES.map((cat) => (
								<div key={cat} className="vf-card flex items-center gap-1.5 px-2 py-1.5 text-sm">
									<IconWell tone={getCapabilityCategoryTone(cat)} size="xs">
										<CapabilityCategoryIcon category={cat} size={11} />
									</IconWell>
									<span className="vf-mono truncate text-xs">{cat}</span>
								</div>
							))}
						</div>
					</div>

					<div>
						<SubLabel
							name="AgentAdapterIcon & ProviderMarks"
							description="11 adaptadores CLI y marcas SVG offline de proveedores"
						/>
						<div className="flex flex-wrap gap-2">
							{AGENT_TYPES.map((ad) => (
								<div key={ad} className="vf-card flex items-center gap-2 px-2.5 py-1.5 text-sm">
									<IconWell tone="succeeded" size="xs">
										<AgentAdapterIcon adapterType={ad} size={12} />
									</IconWell>
									<span className="vf-mono text-xs">{ad}</span>
								</div>
							))}
						</div>
					</div>
				</div>
			</StudioSection>

			<StudioSection
				id="atoms-buttons"
				tier="atoms"
				title="6. ActionButton & Kbd"
				description="6 variantes táctiles, tamaños sm/md, botones icon-only, estados loading/disabled y keycaps."
				sourceHint="packages/ui/src/components/Primitives.tsx · Layout.tsx"
				tokensUsed={[".vf-btn*", ".vf-kbd", "--vf-radius-sm", "--vf-accent-glow"]}
				review={getRev("atoms-buttons")}
				onChangeReview={(next) => onChangeReview("atoms-buttons", next)}
			>
				<div className="flex flex-col gap-4">
					<div>
						<SubLabel
							name="ActionButton — Variantes"
							description="6 intenciones visuales + botones solo icono (aria-label obligatorio)"
						/>
						<div className="flex flex-wrap items-center gap-2">
							<ActionButton variant="default" icon={<Radar size={13} />}>
								Default
							</ActionButton>
							<ActionButton variant="primary" icon={<Plus size={13} />}>
								Primary
							</ActionButton>
							<ActionButton variant="amber" icon={<ShieldCheck size={13} />}>
								Amber Gate
							</ActionButton>
							<ActionButton variant="success" icon={<Check size={13} />}>
								Success
							</ActionButton>
							<ActionButton variant="danger" icon={<Trash2 size={13} />}>
								Danger
							</ActionButton>
							<ActionButton variant="ghost">Ghost</ActionButton>
							<ActionButton variant="danger" size="sm" ariaLabel="Eliminar">
								<Trash2 size={13} aria-hidden="true" />
							</ActionButton>
							<ActionButton variant="ghost" size="sm" ariaLabel="Colapsar sidebar">
								<PanelLeft size={14} aria-hidden="true" />
							</ActionButton>
						</div>
					</div>
					<div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end">
						<div>
							<SubLabel
								name="ActionButton — Tamaños y estados"
								description="sm, md, loading y disabled"
							/>
							<div className="flex flex-wrap items-center gap-2">
								<ActionButton size="sm" variant="primary">
									Small (sm)
								</ActionButton>
								<ActionButton size="md" variant="primary">
									Medium (md)
								</ActionButton>
								<ActionButton variant="primary" loading>
									Loading
								</ActionButton>
								<ActionButton variant="default" disabled>
									Disabled
								</ActionButton>
							</div>
						</div>
						<div>
							<SubLabel name="Kbd" description="Teclas y atajos de teclado" />
							<div className="inline-flex flex-wrap items-center gap-1.5">
								<Kbd>Ctrl</Kbd>
								<Kbd>K</Kbd>
								<Kbd>⌘K</Kbd>
								<Kbd>Esc</Kbd>
								<Kbd>↑</Kbd>
								<Kbd>↓</Kbd>
								<Kbd>↵</Kbd>
							</div>
						</div>
					</div>
				</div>
			</StudioSection>

			<StudioSection
				id="atoms-badges"
				tier="atoms"
				title="7. StatusBadge (26 Estados) & Chips de Metadatos"
				description="Badges semánticos (pulso en running/verifying + icono SVG) y pills inline usados en vistas."
				sourceHint="packages/ui/src/components/Primitives.tsx · AppTopbar · ProjectsView · AgentsView"
				tokensUsed={[".vf-badge", "--vf-*-bg", "--vf-*-border", "--vf-*-fg"]}
				review={getRev("atoms-badges")}
				onChangeReview={(next) => onChangeReview("atoms-badges", next)}
			>
				<div className="flex flex-col gap-4">
					<div>
						<SubLabel
							name="StatusBadge & StatusIcon"
							description="Píldoras sólidas de estado con icono o pulso animado (26 estados del dominio)"
						/>
						<div className="flex flex-wrap gap-2">
							{ALL_STATUSES.map((st) => (
								<StatusBadge key={st} status={st} label={tStatus(locale, st)} />
							))}
							<span
								className="inline-flex items-center gap-1 text-sm"
								style={{ color: "var(--vf-text-muted)" }}
							>
								<StatusIcon status="running" size={12} />
								<span>StatusIcon</span>
							</span>
						</div>
					</div>

					<div className="border-t pt-3" style={{ borderColor: "var(--vf-border-subtle)" }}>
						<SubLabel
							name="Chips de Metadatos inline"
							description="Rama Git, hash de commit, stack detectado, categoría y estado WebSocket"
						/>
						<div className="flex flex-wrap items-center gap-2 text-sm">
							<span
								className="vf-mono inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold"
								style={{
									background: "var(--vf-surface-elevated)",
									border: "1px solid var(--vf-border)",
								}}
							>
								<GitBranch size={12} style={{ color: "var(--vf-accent)" }} />
								<span>main</span>
							</span>
							<span
								className="vf-mono inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs"
								style={{
									background: "var(--vf-surface-elevated)",
									border: "1px solid var(--vf-border-subtle)",
									color: "var(--vf-text-muted)",
								}}
							>
								<GitCommitHorizontal size={12} />
								<span>a41c9f02</span>
							</span>
							<span
								className="vf-mono rounded px-1.5 py-0.5 text-xs"
								style={{
									background: "var(--vf-accent-bg)",
									border: "1px solid var(--vf-accent-border)",
									color: "var(--vf-accent-fg)",
								}}
							>
								typescript
							</span>
							<span
								className="vf-mono rounded px-1.5 py-0.5 text-[10.5px]"
								style={{
									background: "var(--vf-surface-elevated)",
									border: "1px solid var(--vf-border)",
									color: "var(--vf-text-secondary)",
								}}
							>
								cap:mcp
							</span>
							<span
								className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium"
								style={{
									background: "var(--vf-succeeded-bg)",
									border: "1px solid var(--vf-succeeded-border)",
									color: "var(--vf-succeeded)",
								}}
							>
								<Radio size={11} />
								<span>WS Live</span>
							</span>
						</div>
					</div>
				</div>
			</StudioSection>

			<StudioSection
				id="atoms-forms"
				tier="atoms"
				title="8. Controles de Formulario"
				description="FieldLabel, TextInput (simple y leadingIcon), SelectInput, TextArea y checkbox."
				sourceHint="packages/ui/src/components/FormControls.tsx"
				tokensUsed={[".vf-input", ".vf-select", "--vf-surface-elevated", "--vf-accent-glow"]}
				review={getRev("atoms-forms")}
				onChangeReview={(next) => onChangeReview("atoms-forms", next)}
			>
				<div className="flex flex-col gap-4">
					<div>
						<SubLabel
							name="TextInput & SelectInput"
							description="Campos de una línea con FieldLabel, icono opcional, selector nativo y estado deshabilitado"
						/>
						<div className="grid grid-cols-1 gap-3 md:grid-cols-3">
							<div className="flex flex-col gap-1">
								<FieldLabel htmlFor="st-search">Búsqueda con icono</FieldLabel>
								<TextInput
									id="st-search"
									leadingIcon={<Search size={13} />}
									placeholder="Filtrar capacidades..."
								/>
							</div>
							<div className="flex flex-col gap-1">
								<FieldLabel htmlFor="st-select">SelectInput</FieldLabel>
								<SelectInput id="st-select" defaultValue="supervised">
									<option value="supervised">supervised</option>
									<option value="manual">manual</option>
									<option value="auto_limited">auto_limited</option>
								</SelectInput>
							</div>
							<div className="flex flex-col gap-1">
								<FieldLabel htmlFor="st-disabled">Deshabilitado</FieldLabel>
								<TextInput id="st-disabled" disabled value="Solo lectura" />
							</div>
						</div>
					</div>
					<div>
						<SubLabel
							name="TextArea"
							description="Entrada multilínea con soporte monospace para YAML, JSON o prompts"
						/>
						<div className="flex flex-col gap-1">
							<FieldLabel htmlFor="st-yaml">TextArea Monospace</FieldLabel>
							<TextArea
								id="st-yaml"
								rows={3}
								className="vf-mono"
								defaultValue={"schema_version: '1.0'\nname: mvp-workflow"}
							/>
						</div>
					</div>
					<div>
						<SubLabel name="Checkbox" description="Toggle booleano nativo para formularios" />
						<label className="flex w-fit cursor-pointer items-center gap-2 text-sm">
							<input type="checkbox" defaultChecked />
							<span>network_required (checkbox en AgentsView)</span>
						</label>
					</div>
				</div>
			</StudioSection>

			<StudioSection
				id="atoms-feedback"
				tier="atoms"
				title="9. SimpleTooltip, Skeleton, EmptyState & ErrorAlert"
				description="Primitivos de ayuda contextual, carga y estados de vacío o error."
				sourceHint="packages/ui/src/components/Overlays.tsx · Primitives.tsx"
				tokensUsed={["--vf-surface-sunken", "--vf-failed-bg", "--vf-shadow-md"]}
				review={getRev("atoms-feedback")}
				onChangeReview={(next) => onChangeReview("atoms-feedback", next)}
			>
				<div className="flex flex-col gap-4">
					<div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
						<div>
							<SubLabel
								name="SimpleTooltip"
								description="Ayuda flotante al pasar el cursor (Radix Tooltip)"
							/>
							<SimpleTooltip label="Tooltip lateral del sidebar colapsado">
								<ActionButton size="sm">Pasa el cursor aquí (SimpleTooltip)</ActionButton>
							</SimpleTooltip>
						</div>
						<div>
							<SubLabel name="Skeleton" description="Placeholder animado mientras cargan datos" />
							<div className="flex flex-wrap items-center gap-2">
								<Skeleton className="h-7 w-40" />
								<Skeleton className="h-7 w-24" />
							</div>
						</div>
					</div>
					<div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
						<div>
							<SubLabel
								name="EmptyState"
								description="Estado vacío con icono, descripción y acción primaria"
							/>
							<EmptyState
								title="Sin registros todavía"
								description="Estado vacío accionable con IconWell neutro y CTA directo."
								action={
									<ActionButton size="sm" variant="primary">
										Crear primero
									</ActionButton>
								}
							/>
						</div>
						<div>
							<SubLabel
								name="ErrorAlert"
								description="Alerta de fallo con o sin botón de reintento"
							/>
							<div className="flex flex-col gap-2.5">
								<ErrorAlert
									message="Error de ejemplo: No se pudo conectar al daemon local."
									onRetry={() => toast.info("Reintento disparado")}
								/>
								<ErrorAlert message="Error sin botón de reintento (validación de formulario)." />
							</div>
						</div>
					</div>
				</div>
			</StudioSection>
		</>
	);
}
