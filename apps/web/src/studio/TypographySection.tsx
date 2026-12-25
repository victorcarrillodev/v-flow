import { StatusBadge, VFlowBrandMark } from "@vflow/ui";
import { StudioSection } from "./StudioSection.js";
import {
	contrastRatio,
	type SectionReview,
	type StudioTokenSet,
	wcagGrade,
} from "./tokenPresets.js";

interface TypeRoleRow {
	id: string;
	name: string;
	usedIn: string;
	className: string;
	spec: string;
	sample: string;
	colorToken: string;
	colorHex: (t: StudioTokenSet) => string;
}

const TYPE_ROLES: TypeRoleRow[] = [
	{
		id: "display",
		name: "Display / Cifra KPI",
		usedIn: "Usado en: StatCard (números grandes)",
		className: ".vf-type-display",
		spec: "36px · 700 · lh 1.1",
		sample: "42",
		colorToken: "--vf-text",
		colorHex: (t) => t.text,
	},
	{
		id: "page-title",
		name: "Título de Página (H1)",
		usedIn: "Usado en: PageHeader de las 7 vistas",
		className: ".vf-type-page-title",
		spec: "28px · 700 · lh 1.25",
		sample: "Centro de Misión y Ejecuciones",
		colorToken: "--vf-text",
		colorHex: (t) => t.text,
	},
	{
		id: "section-title",
		name: "Título de Sección / Panel (H2)",
		usedIn: "Usado en: Panel, ModalDialog, SlideDrawer",
		className: ".vf-type-section-title",
		spec: "20px · 700 · lh 1.3",
		sample: "Aprobaciones Pendientes y Gates Humanos",
		colorToken: "--vf-text",
		colorHex: (t) => t.text,
	},
	{
		id: "card-title",
		name: "Título de Tarjeta (H3)",
		usedIn: "Usado en: Tarjetas internas y EmptyState",
		className: ".vf-type-card-title",
		spec: "17px · 700 · lh 1.4",
		sample: "Claude Code CLI — Worktree aislado",
		colorToken: "--vf-text",
		colorHex: (t) => t.text,
	},
	{
		id: "subtitle",
		name: "Subtítulo / Descripción",
		usedIn: "Usado en: PageHeader, Panel y cabeceras de Modal",
		className: ".vf-type-subtitle",
		spec: "15px · 700 · lh 1.5",
		sample: "Orquestación local-first con verificación independiente antes de integrar.",
		colorToken: "--vf-text-secondary",
		colorHex: (t) => t.textSecondary,
	},
	{
		id: "body",
		name: "Cuerpo Principal (Base 16px)",
		usedIn: "Usado en: Párrafos, alertas y listas de detalle",
		className: ".vf-type-body",
		spec: "16px · 400 · lh 1.55",
		sample: "Las tareas pasan por verifying antes de marcarse como succeeded en SQLite.",
		colorToken: "--vf-text",
		colorHex: (t) => t.text,
	},
	{
		id: "body-alt",
		name: "Texto Alternativo / Secundario",
		usedIn: "Usado en: EmptyState, avisos de seguridad y notas",
		className: ".vf-type-body-alt",
		spec: "15px · 400 · lh 1.5",
		sample: "No se modificará el árbol de trabajo principal sin aprobación explícita.",
		colorToken: "--vf-text-secondary",
		colorHex: (t) => t.textSecondary,
	},
	{
		id: "label",
		name: "Etiqueta de Formulario / UI",
		usedIn: "Usado en: FieldLabel y encabezados de StatCard",
		className: ".vf-type-label",
		spec: "14px · 500 · lh 1.35",
		sample: "Modo de autonomía supervisado",
		colorToken: "--vf-text-secondary",
		colorHex: (t) => t.textSecondary,
	},
	{
		id: "caption",
		name: "Texto de Ayuda / Caption",
		usedIn: "Usado en: Hints de StatCard, timestamps y pies",
		className: ".vf-type-caption",
		spec: "14px · 400 · lh 1.45",
		sample: "Última verificación hace 2 min · rama vflow/tokens-audit-7f31",
		colorToken: "--vf-text-muted",
		colorHex: (t) => t.textMuted,
	},
	{
		id: "code",
		name: "Código / Datos Monospace",
		usedIn: "Usado en: Rutas, comandos, SHA-256, YAML y diffs",
		className: ".vf-type-code",
		spec: "14px · 400 · lh 1.5",
		sample: "SHA 9f86d081 · 1,248 tok · $0.0142 · 42ms",
		colorToken: "--vf-text",
		colorHex: (t) => t.text,
	},
	{
		id: "micro",
		name: "Micro / Badges / Contadores",
		usedIn: "Usado en: StatusBadge, pills de nodos y contadores",
		className: ".vf-type-micro",
		spec: "12px · 500 · lh 1.3",
		sample: "TIER 0 · TOKENS · 16/16",
		colorToken: "--vf-text-muted",
		colorHex: (t) => t.textMuted,
	},
	{
		id: "subtle",
		name: "Placeholder / Texto Sutil",
		usedIn: "Usado en: Inputs vacíos y texto deshabilitado",
		className: "placeholder",
		spec: "14px · 400 · lh 1.4",
		sample: "Buscar por nombre, ecosistema o ruta...",
		colorToken: "--vf-text-subtle",
		colorHex: (t) => t.textSubtle,
	},
];

export function TypographySection({
	tokens,
	review,
	onChangeReview,
}: {
	tokens: StudioTokenSet;
	review: SectionReview;
	onChangeReview: (next: SectionReview) => void;
}) {
	return (
		<StudioSection
			id="tokens-typography"
			tier="tokens"
			title="4. Marca & Sistema Tipográfico Semántico"
			description="11 roles tipográficos (.vf-type-*) sobre IBM Plex Sans + JetBrains Mono 100% offline y 4 niveles de contraste WCAG."
			sourceHint="packages/ui/src/tokens.css (.vf-type-*) · BrandMark.tsx"
			tokensUsed={[
				".vf-type-page-title",
				".vf-type-subtitle",
				".vf-type-body",
				".vf-type-caption",
				"--vf-text-subtle",
			]}
			review={review}
			onChangeReview={onChangeReview}
		>
			<div className="flex flex-col gap-4">
				<div className="grid grid-cols-1 gap-3 lg:grid-cols-[240px_1fr]">
					<div className="vf-card flex flex-col justify-between gap-3 p-3.5">
						<div className="vf-type-label">VFlowBrandMark & Fuentes</div>
						<div className="flex items-end gap-3">
							<VFlowBrandMark size={18} />
							<VFlowBrandMark size={24} />
							<VFlowBrandMark size={32} />
							<VFlowBrandMark size={44} />
						</div>
						<div className="vf-type-caption">
							UI: <span className="vf-mono">IBM Plex Sans</span>
							<br />
							Datos: <span className="vf-mono">JetBrains Mono</span>
						</div>
					</div>

					{/* Real composition in context */}
					<div
						className="rounded-md p-4"
						style={{ background: "var(--vf-surface)", border: "1px solid var(--vf-border)" }}
					>
						<div className="flex flex-wrap items-center justify-between gap-2">
							<h3 className="vf-type-page-title m-0">Resumen del Proyecto</h3>
							<StatusBadge status="running" />
						</div>
						<p className="vf-type-subtitle mt-1 mb-3">
							Subtítulo descriptivo con jerarquía clara sobre el fondo principal.
						</p>
						<div
							className="rounded-md p-3"
							style={{
								background: "var(--vf-surface-elevated)",
								border: "1px solid var(--vf-border)",
							}}
						>
							<div className="vf-type-section-title">Título de sección dentro de tarjeta</div>
							<p className="vf-type-body mt-1 mb-1">
								Cuerpo principal legible para decisiones operativas y resúmenes de ejecución.
							</p>
							<p className="vf-type-body-alt m-0">
								Texto alternativo o secundario para contexto complementario sin perder legibilidad.
							</p>
							<div
								className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t pt-2"
								style={{ borderColor: "var(--vf-border-subtle)" }}
							>
								<span className="vf-type-caption">Ayuda / metadato · Hace 2 min</span>
								<span className="vf-type-code vf-tabular" style={{ color: "var(--vf-accent-fg)" }}>
									commit a41c9f02
								</span>
							</div>
						</div>
					</div>
				</div>

				{/* Complete 11-role matrix */}
				<div className="flex flex-col gap-2">
					{TYPE_ROLES.map((role) => {
						const hex = role.colorHex(tokens);
						const ratio = contrastRatio(hex, tokens.surface);
						const grade = wcagGrade(ratio);
						return (
							<div
								key={role.id}
								className="vf-card grid grid-cols-1 items-center gap-2 px-3.5 py-2.5 md:grid-cols-[260px_1fr_auto]"
							>
								<div className="flex flex-col">
									<span className="vf-type-label">{role.name}</span>
									<span className="text-xs" style={{ color: "var(--vf-text-muted)" }}>
										{role.usedIn}
									</span>
									<span className="vf-mono text-xs" style={{ color: "var(--vf-text-subtle)" }}>
										{role.className} · {role.spec}
									</span>
								</div>
								<div
									className={`${role.className.startsWith(".") ? role.className.slice(1) : "text-sm"} vf-tabular truncate`}
									style={role.id === "subtle" ? { color: "var(--vf-text-subtle)" } : undefined}
								>
									{role.sample}
								</div>
								<div className="flex shrink-0 items-center gap-1.5">
									<span className="vf-mono text-xs" style={{ color: "var(--vf-text-muted)" }}>
										{role.colorToken}
									</span>
									<span
										className="vf-mono vf-tabular rounded px-1.5 py-0.5 text-xs font-semibold"
										style={{
											background:
												grade === "Fail" ? "var(--vf-failed-bg)" : "var(--vf-succeeded-bg)",
											color: grade === "Fail" ? "var(--vf-failed-fg)" : "var(--vf-succeeded-fg)",
										}}
									>
										{ratio.toFixed(1)}:1 {grade}
									</span>
								</div>
							</div>
						);
					})}
				</div>
			</div>
		</StudioSection>
	);
}
