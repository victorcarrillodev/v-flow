import { type SemanticTone, TONE_VARS } from "@vflow/ui";
import { GeometrySection } from "./GeometrySection.js";
import { StudioSection } from "./StudioSection.js";
import { TypographySection } from "./TypographySection.js";
import {
	bestOnColor,
	contrastRatio,
	type SectionReview,
	type StudioTokenSet,
	wcagGrade,
} from "./tokenPresets.js";

const SEMANTIC_TONES: Array<{
	tone: SemanticTone;
	title: string;
	usedIn: string;
}> = [
	{
		tone: "accent",
		title: "Acento principal",
		usedIn: "Botón primario, navegación activa y foco",
	},
	{
		tone: "running",
		title: "En ejecución",
		usedIn: "Runs, tareas y nodos activos en curso",
	},
	{
		tone: "verifying",
		title: "Verificación y gobierno",
		usedIn: "Checks automáticos, políticas y Capability Hub",
	},
	{
		tone: "approval",
		title: "Requiere aprobación",
		usedIn: "Gates humanos, alertas y árbol Git sucio",
	},
	{
		tone: "succeeded",
		title: "Éxito / Confiable",
		usedIn: "Runs completados, agentes sanos y skills trusted",
	},
	{
		tone: "failed",
		title: "Error / Cuarentena",
		usedIn: "Fallos, acciones destructivas y recursos en cuarentena",
	},
	{
		tone: "interrupted",
		title: "Interrumpido / Bloqueado",
		usedIn: "Runs pausados tras crash o agentes degradados",
	},
	{
		tone: "neutral",
		title: "Neutro / Borrador",
		usedIn: "Borradores (draft), modo manual e ítems sin alerta",
	},
];

export function FoundationsSections({
	tokens,
	reviews,
	onChangeReview,
}: {
	tokens: StudioTokenSet;
	reviews: Record<string, SectionReview>;
	onChangeReview: (id: string, next: SectionReview) => void;
}) {
	const getRev = (id: string): SectionReview => reviews[id] ?? { status: "pending", note: "" };

	const surfaceLayers = [
		{
			title: "Fondo de la app",
			varName: "--vf-bg",
			hex: tokens.bg,
			role: "Lienzo principal detrás de toda la interfaz",
		},
		{
			title: "Pozos hundidos",
			varName: "--vf-surface-sunken",
			hex: tokens.surfaceSunken,
			role: "Consola de logs, estados vacíos y barras empotradas",
		},
		{
			title: "Paneles y barras",
			varName: "--vf-surface",
			hex: tokens.surface,
			role: "Fondo de paneles, barra superior, sidebar y modales",
		},
		{
			title: "Tarjetas y controles",
			varName: "--vf-surface-elevated",
			hex: tokens.surfaceElevated,
			role: "Tarjetas internas, campos de texto y botones base",
		},
		{
			title: "Estado hover",
			varName: "--vf-surface-hover",
			hex: tokens.surfaceHover,
			role: "Resalte al pasar el cursor sobre elementos clicables",
		},
	];

	const textLayers = [
		{
			title: "Texto principal",
			varName: "--vf-text",
			hex: tokens.text,
			ratio: contrastRatio(tokens.text, tokens.surface),
			role: "Títulos, cifras KPI y cuerpo principal",
		},
		{
			title: "Subtítulos y alternativo",
			varName: "--vf-text-secondary",
			hex: tokens.textSecondary,
			ratio: contrastRatio(tokens.textSecondary, tokens.surface),
			role: "Subtítulos, etiquetas de campos y descripciones",
		},
		{
			title: "Ayuda y metadatos",
			varName: "--vf-text-muted",
			hex: tokens.textMuted,
			ratio: contrastRatio(tokens.textMuted, tokens.surface),
			role: "Fechas, rutas, hashes y notas de apoyo",
		},
		{
			title: "Placeholders y sutil",
			varName: "--vf-text-subtle",
			hex: tokens.textSubtle,
			ratio: contrastRatio(tokens.textSubtle, tokens.surface),
			role: "Texto guía en inputs vacíos y deshabilitados",
		},
	];

	const borderLayers = [
		{
			title: "Divisor suave",
			varName: "--vf-border-subtle",
			role: "Líneas internas entre filas y cabeceras",
			border: "1px solid var(--vf-border-subtle)",
		},
		{
			title: "Borde estándar",
			varName: "--vf-border",
			role: "Contorno base de paneles, tarjetas e inputs",
			border: "1px solid var(--vf-border)",
		},
		{
			title: "Borde reforzado",
			varName: "--vf-border-strong",
			role: "Hover, modales, drawers y teclas <Kbd>",
			border: "1px solid var(--vf-border-strong)",
		},
		{
			title: "Anillo de foco (teclado)",
			varName: "--vf-focus-ring",
			role: "Indicador visible al navegar con Tab",
			border: "2px solid var(--vf-focus-ring)",
		},
	];

	return (
		<>
			<StudioSection
				id="tokens-surfaces"
				tier="tokens"
				title="1. Fondos, Textos, Bordes, Consola y Diffs"
				description="Cada color explicado según su papel real en la interfaz y su contraste WCAG sobre paneles."
				sourceHint="packages/ui/src/tokens.css"
				tokensUsed={["--vf-bg", "--vf-surface*", "--vf-text*", "--vf-border*", "--vf-console-*"]}
				review={getRev("tokens-surfaces")}
				onChangeReview={(next) => onChangeReview("tokens-surfaces", next)}
			>
				<div className="flex flex-col gap-4">
					<div>
						<div className="vf-type-label mb-2">
							Capas de fondo y profundidad (de más oscuro a más claro)
						</div>
						<div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
							{surfaceLayers.map((s) => (
								<div
									key={s.varName}
									className="rounded-md p-3 text-sm"
									style={{ background: `var(${s.varName})`, border: "1px solid var(--vf-border)" }}
								>
									<div className="font-semibold">{s.title}</div>
									<div className="mt-1 text-[13px]" style={{ color: "var(--vf-text-secondary)" }}>
										{s.role}
									</div>
									<div className="vf-mono mt-1.5 text-xs" style={{ color: "var(--vf-text-muted)" }}>
										{s.varName} · {s.hex}
									</div>
								</div>
							))}
						</div>
					</div>

					<div>
						<div className="vf-type-label mb-2">
							Colores de texto (jerarquía de lectura y contraste WCAG)
						</div>
						<div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
							{textLayers.map((tItem) => {
								const grade = wcagGrade(tItem.ratio);
								return (
									<div
										key={tItem.varName}
										className="rounded-md p-3 text-sm"
										style={{
											background: "var(--vf-surface)",
											border: "1px solid var(--vf-border)",
										}}
									>
										<div className="flex items-center justify-between gap-2">
											<span className="font-semibold" style={{ color: `var(${tItem.varName})` }}>
												{tItem.title}
											</span>
											<span
												className="vf-mono vf-tabular rounded px-1.5 py-0.5 text-xs font-semibold"
												style={{
													background:
														grade === "Fail"
															? "var(--vf-failed-bg)"
															: grade === "Large"
																? "var(--vf-approval-bg)"
																: "var(--vf-succeeded-bg)",
													color:
														grade === "Fail"
															? "var(--vf-failed-fg)"
															: grade === "Large"
																? "var(--vf-approval-fg)"
																: "var(--vf-succeeded-fg)",
												}}
											>
												{tItem.ratio.toFixed(1)}:1 {grade}
											</span>
										</div>
										<div className="mt-1 text-[13px]" style={{ color: "var(--vf-text-secondary)" }}>
											{tItem.role}
										</div>
										<div className="vf-mono mt-1 text-xs" style={{ color: "var(--vf-text-muted)" }}>
											{tItem.varName} · {tItem.hex}
										</div>
									</div>
								);
							})}
						</div>
					</div>

					<div>
						<div className="vf-type-label mb-2">Bordes, divisores y foco de teclado</div>
						<div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
							{borderLayers.map((b) => (
								<div
									key={b.varName}
									className="rounded-md px-3 py-2.5 text-sm"
									style={{ background: "var(--vf-surface-elevated)", border: b.border }}
								>
									<div className="font-semibold">{b.title}</div>
									<div className="mt-0.5 text-[13px]" style={{ color: "var(--vf-text-secondary)" }}>
										{b.role}
									</div>
									<div className="vf-mono mt-1 text-xs" style={{ color: "var(--vf-text-muted)" }}>
										{b.varName}
									</div>
								</div>
							))}
						</div>
					</div>

					<div>
						<div className="vf-type-label mb-2">Consola de salida y visor de cambios (Diff)</div>
						<div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
							<div
								className="rounded-md px-3 py-2.5 text-sm"
								style={{
									background: "var(--vf-console-bg)",
									color: "var(--vf-console-fg)",
									border: "1px solid var(--vf-border)",
								}}
							>
								<div className="font-semibold">Terminal / Consola ANSI</div>
								<div className="vf-mono mt-0.5 text-xs" style={{ color: "var(--vf-text-muted)" }}>
									Fondo y texto de logs en vivo (--vf-console-bg/fg)
								</div>
							</div>
							<div
								className="rounded-md px-3 py-2.5 text-sm"
								style={{
									background: "var(--vf-diff-add-bg)",
									color: "var(--vf-succeeded-fg)",
									border: "1px solid var(--vf-succeeded-border)",
								}}
							>
								<div className="font-semibold">+ Código añadido</div>
								<div
									className="vf-mono mt-0.5 text-xs"
									style={{ color: "var(--vf-text-secondary)" }}
								>
									Resalte verde en DiffViewer (--vf-diff-add-bg)
								</div>
							</div>
							<div
								className="rounded-md px-3 py-2.5 text-sm"
								style={{
									background: "var(--vf-diff-del-bg)",
									color: "var(--vf-failed-fg)",
									border: "1px solid var(--vf-failed-border)",
								}}
							>
								<div className="font-semibold">- Código eliminado</div>
								<div
									className="vf-mono mt-0.5 text-xs"
									style={{ color: "var(--vf-text-secondary)" }}
								>
									Resalte rojo en DiffViewer (--vf-diff-del-bg)
								</div>
							</div>
						</div>
					</div>
				</div>
			</StudioSection>

			<StudioSection
				id="tokens-semantic"
				tier="tokens"
				title="2. Colores Semánticos de Estado (Rampas de 6 Partes)"
				description="Cada estado operativo genera 6 variaciones coordinadas para botones, badges, alertas y nodos."
				sourceHint="packages/ui/src/components/Icons.tsx (TONE_VARS)"
				tokensUsed={["--vf-<estado>", "-fg", "-bg", "-border", "-on", "-glow"]}
				review={getRev("tokens-semantic")}
				onChangeReview={(next) => onChangeReview("tokens-semantic", next)}
			>
				<div className="flex flex-col gap-3">
					<div
						className="rounded-md px-3 py-2.5 text-[13.5px]"
						style={{
							background: "var(--vf-surface-sunken)",
							border: "1px solid var(--vf-border-subtle)",
							color: "var(--vf-text-secondary)",
						}}
					>
						<strong>Qué controla cada parte:</strong> Sólido (botones y puntos) · Texto (etiquetas)
						· Fondo (badges y alertas) · Borde (contorno) · Sobre color (texto encima del sólido) ·
						Brillo (halo activo).
					</div>
					<div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
						{SEMANTIC_TONES.map(({ tone, title, usedIn }) => {
							const v = TONE_VARS[tone];
							const hex = tokens[tone];
							const onHex = bestOnColor(hex);
							const onRatio = contrastRatio(hex, onHex);
							return (
								<div
									key={tone}
									className="rounded-md p-3 text-sm"
									style={{ background: v.bg, border: `1px solid ${v.border}` }}
								>
									<div className="flex items-center justify-between gap-2">
										<span className="font-semibold" style={{ color: v.fg }}>
											{title}
										</span>
										<span
											className="h-4 w-4 shrink-0 rounded-full"
											style={{ background: v.solid, boxShadow: `0 0 10px ${v.glow}` }}
										/>
									</div>
									<div className="mt-1 text-[13px]" style={{ color: "var(--vf-text-secondary)" }}>
										{usedIn}
									</div>
									<div className="mt-2 flex items-center justify-between gap-2">
										<span
											className="vf-mono rounded px-2 py-0.5 text-xs font-semibold"
											style={{ background: v.solid, color: v.on }}
										>
											Sobre color ({onRatio.toFixed(1)}:1)
										</span>
										<span className="vf-mono text-xs" style={{ color: "var(--vf-text-muted)" }}>
											{tone} · {hex}
										</span>
									</div>
								</div>
							);
						})}
					</div>
				</div>
			</StudioSection>

			<GeometrySection
				tokens={tokens}
				review={getRev("tokens-geometry")}
				onChangeReview={(next) => onChangeReview("tokens-geometry", next)}
			/>

			<TypographySection
				tokens={tokens}
				review={getRev("tokens-typography")}
				onChangeReview={(next) => onChangeReview("tokens-typography", next)}
			/>
		</>
	);
}
