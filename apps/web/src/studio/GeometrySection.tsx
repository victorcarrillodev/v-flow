import { ActionButton } from "@vflow/ui";
import { RotateCw } from "lucide-react";
import { useState } from "react";
import { StudioSection } from "./StudioSection.js";
import type { SectionReview, StudioTokenSet } from "./tokenPresets.js";

const SPACE_TOKENS = [
	{ name: "--vf-space-1", px: "4px", role: "Icono + texto" },
	{ name: "--vf-space-2", px: "8px", role: "Entre botones / badges" },
	{ name: "--vf-space-3", px: "12px", role: "Entre tarjetas" },
	{ name: "--vf-space-4", px: "16px", role: "Padding de paneles" },
	{ name: "--vf-space-5", px: "20px", role: "Margen de vista" },
	{ name: "--vf-space-6", px: "24px", role: "Entre secciones" },
	{ name: "--vf-space-8", px: "32px", role: "Bloques amplios" },
];

const SHADOW_LEVELS = [
	{
		token: "--vf-shadow-none",
		title: "Nivel 0 · Sin elevación",
		usedIn: "Lienzo base y bloques planos",
		surface: "var(--vf-surface-sunken)",
		border: "var(--vf-border-subtle)",
		lift: "translateY(0px)",
	},
	{
		token: "--vf-shadow-xs",
		title: "Nivel 1 · Sutil",
		usedIn: "Botones y tarjetas en reposo",
		surface: "var(--vf-surface)",
		border: "var(--vf-border-subtle)",
		lift: "translateY(-1px)",
	},
	{
		token: "--vf-shadow-sm",
		title: "Nivel 2 · Panel",
		usedIn: "Paneles principales y hover",
		surface: "var(--vf-surface-elevated)",
		border: "var(--vf-border)",
		lift: "translateY(-2px)",
	},
	{
		token: "--vf-shadow-md",
		title: "Nivel 3 · Flotante",
		usedIn: "Tooltips, toasts y KPIs hover",
		surface: "var(--vf-surface-elevated)",
		border: "var(--vf-border-strong)",
		lift: "translateY(-4px)",
	},
	{
		token: "--vf-shadow-lg",
		title: "Nivel 4 · Modal",
		usedIn: "Diálogos, drawers y Ctrl+K",
		surface: "var(--vf-surface-hover)",
		border: "var(--vf-border-strong)",
		lift: "translateY(-6px)",
	},
];

export function GeometrySection({
	tokens,
	review,
	onChangeReview,
}: {
	tokens: StudioTokenSet;
	review: SectionReview;
	onChangeReview: (next: SectionReview) => void;
}) {
	const [animKey, setAnimKey] = useState(0);

	const radiusItems = [
		{
			title: "Pequeño",
			varName: "--vf-radius-sm",
			val: `${tokens.radiusSm}px`,
			radius: "var(--vf-radius-sm)",
			usedIn: "Botones, inputs, menú",
		},
		{
			title: "Mediano",
			varName: "--vf-radius-md",
			val: `${tokens.radiusMd}px`,
			radius: "var(--vf-radius-md)",
			usedIn: "Paneles, tarjetas, tablas",
		},
		{
			title: "Grande",
			varName: "--vf-radius-lg",
			val: `${tokens.radiusLg}px`,
			radius: "var(--vf-radius-lg)",
			usedIn: "Modales y canvas workflow",
		},
		{
			title: "Píldora",
			varName: "999px",
			val: "999px",
			radius: "999px",
			usedIn: "Badges, contadores, scroll",
		},
	];

	return (
		<StudioSection
			id="tokens-geometry"
			tier="tokens"
			title="3. Espaciado, Radios, Sombras, Animaciones & Marco"
			description="Cómo se miden márgenes, redondeos, elevación y dimensiones del contenedor."
			sourceHint="packages/ui/src/tokens.css"
			tokensUsed={["--vf-space-*", "--vf-radius-*", "--vf-shadow-*", "--vf-duration-*", "--vf-c-*"]}
			review={review}
			onChangeReview={onChangeReview}
		>
			<div className="flex flex-col gap-4">
				<div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
					{/* Spacing */}
					<div className="vf-card flex flex-col gap-2 p-3.5">
						<div className="vf-type-card-title">Espaciado interno (márgenes y separación)</div>
						{SPACE_TOKENS.map((sp) => (
							<div key={sp.name} className="flex items-center gap-2 text-sm">
								<span className="w-36 shrink-0" style={{ color: "var(--vf-text-secondary)" }}>
									{sp.role}
								</span>
								<span
									className="h-2.5 shrink-0 rounded-sm"
									style={{ width: sp.px, background: "var(--vf-accent)" }}
								/>
								<span className="vf-mono vf-tabular shrink-0 text-xs">{sp.px}</span>
								<span
									className="vf-mono truncate text-xs"
									style={{ color: "var(--vf-text-muted)" }}
								>
									({sp.name})
								</span>
							</div>
						))}
					</div>

					{/* Border Radii */}
					<div className="vf-card flex flex-col justify-between gap-3 p-3.5">
						<div className="vf-type-card-title">Redondeo de esquinas (Radios en vivo)</div>
						<div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
							{radiusItems.map((r) => (
								<div
									key={r.title}
									className="flex flex-col items-center justify-center p-2.5 text-center text-sm"
									style={{
										background: "var(--vf-surface)",
										border: "1px solid var(--vf-border-strong)",
										borderRadius: r.radius,
									}}
								>
									<span className="font-semibold">{r.title}</span>
									<span className="vf-mono vf-tabular text-xs">{r.val}</span>
									<span
										className="mt-1 text-[10px] leading-tight"
										style={{ color: "var(--vf-text-muted)" }}
									>
										{r.usedIn}
									</span>
								</div>
							))}
						</div>
						<div
							className="flex flex-wrap gap-3 border-t pt-2 text-xs"
							style={{ borderColor: "var(--vf-border-subtle)", color: "var(--vf-text-secondary)" }}
						>
							<span>
								Altura barra superior: <strong className="vf-mono">{tokens.topbarHeight}px</strong>
							</span>
							<span>·</span>
							<span>
								Ancho menú abierto: <strong className="vf-mono">{tokens.sidebarWidth}px</strong>
							</span>
							<span>·</span>
							<span>
								Menú colapsado: <strong className="vf-mono">60px</strong>
							</span>
						</div>
					</div>
				</div>

				{/* Shadows */}
				<div>
					<div className="vf-type-label mb-2">
						Elevación y sombras graduales (de Nivel 0 plana a Nivel 4 modal · activo:{" "}
						<span className="vf-mono">{tokens.shadowLevel}</span>)
					</div>
					<div
						className="grid grid-cols-1 gap-3 rounded-md p-4 sm:grid-cols-2 lg:grid-cols-5"
						style={{ background: "var(--vf-bg)", border: "1px solid var(--vf-border-subtle)" }}
					>
						{SHADOW_LEVELS.map((sh) => (
							<div
								key={sh.token}
								className="rounded-md p-3 text-sm"
								style={{
									background: sh.surface,
									border: `1px solid ${sh.border}`,
									boxShadow: `var(${sh.token})`,
									transform: sh.lift,
								}}
							>
								<div className="font-semibold">{sh.title}</div>
								<div className="mt-0.5 text-xs" style={{ color: "var(--vf-text-secondary)" }}>
									{sh.usedIn}
								</div>
								<div className="vf-mono mt-1.5 text-xs" style={{ color: "var(--vf-text-muted)" }}>
									{sh.token}
								</div>
							</div>
						))}
					</div>
				</div>

				{/* Motion */}
				<div className="vf-card flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-sm">
					<div
						className="flex flex-wrap items-center gap-2"
						style={{ color: "var(--vf-text-secondary)" }}
					>
						<span>
							<strong>Transición rápida 130ms</strong> (hover, foco y botones)
						</span>
						<span>·</span>
						<span>
							<strong>Entrada suave 200ms</strong> (modales, paletas y toasts)
						</span>
					</div>
					<div className="flex items-center gap-2">
						<span
							key={animKey}
							className="vf-animate-in vf-mono rounded px-2 py-0.5 text-xs"
							style={{ background: "var(--vf-accent-bg)", color: "var(--vf-accent-fg)" }}
						>
							.vf-animate-in
						</span>
						<ActionButton
							size="sm"
							icon={<RotateCw size={12} />}
							onClick={() => setAnimKey((k) => k + 1)}
						>
							Replay
						</ActionButton>
					</div>
				</div>
			</div>
		</StudioSection>
	);
}
