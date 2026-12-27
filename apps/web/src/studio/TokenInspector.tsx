import { ActionButton, FieldLabel, type Locale } from "@vflow/ui";
import { Copy, Globe, Moon, Palette, RotateCcw, Sliders, Sun } from "lucide-react";
import {
	bestOnColor,
	contrastRatio,
	type ShadowLevel,
	STUDIO_PRESETS,
	type StudioTokenSet,
	wcagGrade,
} from "./tokenPresets.js";

const SURFACE_FIELDS: Array<{ key: keyof StudioTokenSet; label: string; varName: string }> = [
	{ key: "bg", label: "Fondo de app", varName: "--vf-bg" },
	{ key: "surfaceSunken", label: "Pozos / Consola", varName: "--vf-surface-sunken" },
	{ key: "surface", label: "Paneles / Barras", varName: "--vf-surface" },
	{ key: "surfaceElevated", label: "Tarjetas / Inputs", varName: "--vf-surface-elevated" },
	{ key: "surfaceHover", label: "Hover interactivo", varName: "--vf-surface-hover" },
	{ key: "text", label: "Texto principal", varName: "--vf-text" },
	{ key: "textSecondary", label: "Subtítulos / Alt.", varName: "--vf-text-secondary" },
	{ key: "textMuted", label: "Ayuda / Metadatos", varName: "--vf-text-muted" },
	{ key: "textSubtle", label: "Placeholder / Sutil", varName: "--vf-text-subtle" },
];

const SEMANTIC_FIELDS: Array<{ key: keyof StudioTokenSet; label: string; varName: string }> = [
	{ key: "accent", label: "Acento (CTA)", varName: "--vf-accent" },
	{ key: "running", label: "En ejecución", varName: "--vf-running" },
	{ key: "verifying", label: "Verificación", varName: "--vf-verifying" },
	{ key: "approval", label: "Aprobación", varName: "--vf-approval" },
	{ key: "succeeded", label: "Éxito / Trusted", varName: "--vf-succeeded" },
	{ key: "failed", label: "Error / Cuarentena", varName: "--vf-failed" },
	{ key: "interrupted", label: "Interrumpido", varName: "--vf-interrupted" },
	{ key: "neutral", label: "Neutro / Borrador", varName: "--vf-neutral" },
];

const SHADOW_LEVELS: ShadowLevel[] = ["flat", "subtle", "elevated", "deep"];

function ColorControl({
	label,
	varName,
	value,
	onChange,
	contrastTarget,
}: {
	label: string;
	varName: string;
	value: string;
	onChange: (next: string) => void;
	contrastTarget?: string;
}) {
	const ratio = contrastTarget ? contrastRatio(value, contrastTarget) : null;
	const grade = ratio !== null ? wcagGrade(ratio) : null;
	return (
		<div
			className="flex items-center justify-between gap-2 text-[13px]"
			title={`${label} (${varName})`}
		>
			<span className="truncate" style={{ color: "var(--vf-text-secondary)" }}>
				{label}
			</span>
			<div className="flex shrink-0 items-center gap-1.5">
				{ratio !== null && grade && (
					<span
						className="vf-mono vf-tabular rounded px-1.5 py-0.5 text-[11.5px] font-semibold"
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
							border: `1px solid ${
								grade === "Fail"
									? "var(--vf-failed-border)"
									: grade === "Large"
										? "var(--vf-approval-border)"
										: "var(--vf-succeeded-border)"
							}`,
						}}
					>
						{ratio.toFixed(1)}:1 {grade}
					</span>
				)}
				<span className="vf-mono text-xs" style={{ color: "var(--vf-text-muted)" }}>
					{value}
				</span>
				<input
					type="color"
					aria-label={label}
					value={value}
					onChange={(e) => onChange(e.target.value)}
					className="h-6 w-7 cursor-pointer rounded border p-0"
					style={{ borderColor: "var(--vf-border)", background: "transparent" }}
				/>
			</div>
		</div>
	);
}

export function TokenInspector({
	presetId,
	theme,
	locale,
	tokens,
	onSelectPreset,
	onToggleTheme,
	onToggleLocale,
	onChangeToken,
	onCopyReport,
	onReset,
}: {
	presetId: string;
	theme: "dark" | "light";
	locale: Locale;
	tokens: StudioTokenSet;
	onSelectPreset: (id: string) => void;
	onToggleTheme: () => void;
	onToggleLocale: () => void;
	onChangeToken: <K extends keyof StudioTokenSet>(key: K, value: StudioTokenSet[K]) => void;
	onCopyReport: () => void;
	onReset: () => void;
}) {
	return (
		<aside
			className="flex w-full shrink-0 flex-col justify-between lg:sticky lg:top-[var(--vf-c-topbar-height)] lg:h-[calc(100vh-var(--vf-c-topbar-height))] lg:w-[344px]"
			style={{
				background: "var(--vf-surface)",
				borderRight: "1px solid var(--vf-border)",
			}}
		>
			<div className="flex flex-col gap-4 overflow-auto p-3.5">
				{/* Mode + Presets */}
				<div className="flex flex-col gap-2">
					<div className="flex items-center justify-between">
						<span className="flex items-center gap-1.5 text-sm font-semibold">
							<Palette size={14} aria-hidden="true" style={{ color: "var(--vf-accent)" }} />
							<span>Presets & Modo</span>
						</span>
						<div className="flex gap-1">
							<ActionButton
								size="sm"
								icon={theme === "dark" ? <Sun size={12} /> : <Moon size={12} />}
								onClick={onToggleTheme}
							>
								{theme === "dark" ? "Light" : "Dark"}
							</ActionButton>
							<ActionButton size="sm" icon={<Globe size={12} />} onClick={onToggleLocale}>
								{locale.toUpperCase()}
							</ActionButton>
						</div>
					</div>
					<div className="grid grid-cols-2 gap-1.5">
						{STUDIO_PRESETS.map((p) => (
							<ActionButton
								key={p.id}
								size="sm"
								variant={presetId === p.id ? "primary" : "default"}
								onClick={() => onSelectPreset(p.id)}
							>
								{p.label}
							</ActionButton>
						))}
					</div>
				</div>

				{/* Surfaces & Typography */}
				<div
					className="flex flex-col gap-2 border-t pt-3"
					style={{ borderColor: "var(--vf-border-subtle)" }}
				>
					<FieldLabel>Superficies & Texto</FieldLabel>
					{SURFACE_FIELDS.map((f) => (
						<ColorControl
							key={f.key}
							label={f.label}
							varName={f.varName}
							value={String(tokens[f.key])}
							contrastTarget={
								f.key === "text" ||
								f.key === "textSecondary" ||
								f.key === "textMuted" ||
								f.key === "textSubtle"
									? tokens.surface
									: undefined
							}
							onChange={(val) => onChangeToken(f.key, val)}
						/>
					))}
				</div>

				{/* Semantic Colors */}
				<div
					className="flex flex-col gap-2 border-t pt-3"
					style={{ borderColor: "var(--vf-border-subtle)" }}
				>
					<FieldLabel>Colores Semánticos (vs on-color)</FieldLabel>
					{SEMANTIC_FIELDS.map((f) => {
						const hex = String(tokens[f.key]);
						return (
							<ColorControl
								key={f.key}
								label={f.label}
								varName={f.varName}
								value={hex}
								contrastTarget={bestOnColor(hex)}
								onChange={(val) => onChangeToken(f.key, val)}
							/>
						);
					})}
				</div>

				{/* Geometry & Depth */}
				<div
					className="flex flex-col gap-2.5 border-t pt-3"
					style={{ borderColor: "var(--vf-border-subtle)" }}
				>
					<span className="flex items-center gap-1.5 text-sm font-semibold">
						<Sliders size={14} aria-hidden="true" style={{ color: "var(--vf-accent)" }} />
						<span>Geometría & Profundidad</span>
					</span>

					<label className="flex flex-col gap-1 text-[13px]">
						<div className="flex justify-between">
							<span style={{ color: "var(--vf-text-secondary)" }}>Radio base</span>
							<span className="vf-mono vf-tabular">{tokens.radiusMd}px</span>
						</div>
						<input
							type="range"
							min={2}
							max={14}
							value={tokens.radiusMd}
							onChange={(e) => {
								const md = Number(e.target.value);
								onChangeToken("radiusMd", md);
								onChangeToken("radiusSm", Math.max(2, md - 6));
								onChangeToken("radiusLg", md + 6);
							}}
						/>
					</label>

					<label className="flex flex-col gap-1 text-[13px]">
						<div className="flex justify-between">
							<span style={{ color: "var(--vf-text-secondary)" }}>Opacidad de bordes</span>
							<span className="vf-mono vf-tabular">{Math.round(tokens.borderAlpha * 100)}%</span>
						</div>
						<input
							type="range"
							min={8}
							max={36}
							value={Math.round(tokens.borderAlpha * 100)}
							onChange={(e) => onChangeToken("borderAlpha", Number(e.target.value) / 100)}
						/>
					</label>

					<div className="flex flex-col gap-1 text-[13px]">
						<span style={{ color: "var(--vf-text-secondary)" }}>Elevación / Sombras</span>
						<div className="grid grid-cols-4 gap-1">
							{SHADOW_LEVELS.map((lvl) => (
								<ActionButton
									key={lvl}
									size="sm"
									variant={tokens.shadowLevel === lvl ? "primary" : "default"}
									onClick={() => onChangeToken("shadowLevel", lvl)}
								>
									{lvl}
								</ActionButton>
							))}
						</div>
					</div>

					<label className="flex flex-col gap-1 text-[13px]">
						<div className="flex justify-between">
							<span style={{ color: "var(--vf-text-secondary)" }}>Topbar height</span>
							<span className="vf-mono vf-tabular">{tokens.topbarHeight}px</span>
						</div>
						<input
							type="range"
							min={44}
							max={64}
							value={tokens.topbarHeight}
							onChange={(e) => onChangeToken("topbarHeight", Number(e.target.value))}
						/>
					</label>

					<label className="flex flex-col gap-1 text-[13px]">
						<div className="flex justify-between">
							<span style={{ color: "var(--vf-text-secondary)" }}>Sidebar width</span>
							<span className="vf-mono vf-tabular">{tokens.sidebarWidth}px</span>
						</div>
						<input
							type="range"
							min={196}
							max={264}
							value={tokens.sidebarWidth}
							onChange={(e) => onChangeToken("sidebarWidth", Number(e.target.value))}
						/>
					</label>
				</div>
			</div>

			{/* Sticky Footer Actions */}
			<div
				className="flex gap-2 p-3"
				style={{
					background: "var(--vf-surface-elevated)",
					borderTop: "1px solid var(--vf-border)",
				}}
			>
				<ActionButton
					variant="primary"
					size="sm"
					className="flex-1"
					icon={<Copy size={13} />}
					onClick={onCopyReport}
				>
					Copiar reporte
				</ActionButton>
				<ActionButton size="sm" icon={<RotateCcw size={13} />} onClick={onReset}>
					Resetear
				</ActionButton>
			</div>
		</aside>
	);
}
