export type ShadowLevel = "flat" | "subtle" | "elevated" | "deep";

export interface StudioTokenSet {
	bg: string;
	surface: string;
	surfaceElevated: string;
	surfaceHover: string;
	surfaceSunken: string;
	text: string;
	textSecondary: string;
	textMuted: string;
	textSubtle: string;
	accent: string;
	running: string;
	verifying: string;
	approval: string;
	succeeded: string;
	failed: string;
	interrupted: string;
	neutral: string;
	radiusSm: number;
	radiusMd: number;
	radiusLg: number;
	borderAlpha: number;
	shadowLevel: ShadowLevel;
	topbarHeight: number;
	sidebarWidth: number;
}

export interface StudioPreset {
	id: string;
	label: string;
	dark: StudioTokenSet;
	light: StudioTokenSet;
}

export interface SectionReview {
	status: "pending" | "ok" | "fix";
	note: string;
}

const SHARED_GEOMETRY = {
	radiusSm: 5,
	radiusMd: 11,
	radiusLg: 17,
	borderAlpha: 0.09,
	shadowLevel: "elevated" as ShadowLevel,
	topbarHeight: 54,
	sidebarWidth: 248,
};

const LIGHT_BASE: StudioTokenSet = {
	bg: "#e9eef5",
	surface: "#ffffff",
	surfaceElevated: "#f8fafc",
	surfaceHover: "#eef2f7",
	surfaceSunken: "#f1f5f9",
	text: "#0b1220",
	textSecondary: "#334155",
	textMuted: "#4f6078",
	textSubtle: "#64748b",
	accent: "#2563eb",
	running: "#be185d",
	verifying: "#6d28d9",
	approval: "#b45309",
	succeeded: "#047857",
	failed: "#b91c1c",
	interrupted: "#8c4f35",
	neutral: "#52627a",
	...SHARED_GEOMETRY,
	borderAlpha: 0.1,
};

export const STUDIO_PRESETS: StudioPreset[] = [
	{
		id: "obsidian",
		label: "Obsidian Cockpit",
		dark: {
			bg: "#05070b",
			surface: "#111722",
			surfaceElevated: "#18202f",
			surfaceHover: "#202b3e",
			surfaceSunken: "#0b0f16",
			text: "#f4f7fb",
			textSecondary: "#c5d1e2",
			textMuted: "#94a6be",
			textSubtle: "#72859e",
			accent: "#60a5fa",
			running: "#f472b6",
			verifying: "#a78bfa",
			approval: "#e5a93c",
			succeeded: "#10b981",
			failed: "#ef4444",
			interrupted: "#c28466",
			neutral: "#8b9bb2",
			...SHARED_GEOMETRY,
		},
		light: LIGHT_BASE,
	},
	{
		id: "carbon",
		label: "Midnight Carbon",
		dark: {
			bg: "#050507",
			surface: "#131318",
			surfaceElevated: "#1b1b22",
			surfaceHover: "#24242d",
			surfaceSunken: "#0c0c10",
			text: "#fafafa",
			textSecondary: "#d4d4d8",
			textMuted: "#a1a1aa",
			textSubtle: "#7c7c86",
			accent: "#60a5fa",
			running: "#f472b6",
			verifying: "#c084fc",
			approval: "#e5a93c",
			succeeded: "#34d399",
			failed: "#f87171",
			interrupted: "#c28466",
			neutral: "#a1a1aa",
			...SHARED_GEOMETRY,
		},
		light: { ...LIGHT_BASE, accent: "#2563eb", running: "#be185d" },
	},
	{
		id: "nordic",
		label: "Nordic Slate",
		dark: {
			bg: "#060a14",
			surface: "#131d33",
			surfaceElevated: "#1b2844",
			surfaceHover: "#243558",
			surfaceSunken: "#0d1426",
			text: "#f4f8fc",
			textSecondary: "#cbd5e1",
			textMuted: "#94a3b8",
			textSubtle: "#71849e",
			accent: "#60a5fa",
			running: "#f472b6",
			verifying: "#818cf8",
			approval: "#e5a93c",
			succeeded: "#22c55e",
			failed: "#fb7185",
			interrupted: "#c28466",
			neutral: "#94a3b8",
			...SHARED_GEOMETRY,
		},
		light: { ...LIGHT_BASE, accent: "#1d4ed8", running: "#be185d" },
	},
	{
		id: "graphite",
		label: "Warm Graphite",
		dark: {
			bg: "#080706",
			surface: "#191714",
			surfaceElevated: "#23201c",
			surfaceHover: "#2e2a25",
			surfaceSunken: "#11100e",
			text: "#f7f6f2",
			textSecondary: "#d6d3cd",
			textMuted: "#a8a29e",
			textSubtle: "#827c77",
			accent: "#60a5fa",
			running: "#f472b6",
			verifying: "#a78bfa",
			approval: "#e5a93c",
			succeeded: "#22c55e",
			failed: "#ef4444",
			interrupted: "#c28466",
			neutral: "#a8a29e",
			...SHARED_GEOMETRY,
		},
		light: { ...LIGHT_BASE, bg: "#f7f6f3", surfaceSunken: "#efede8" },
	},
];

export function hexToRgb(hex: string): [number, number, number] {
	const clean = hex.replace("#", "").trim();
	const full =
		clean.length === 3
			? clean
					.split("")
					.map((c) => `${c}${c}`)
					.join("")
			: clean.padEnd(6, "0").slice(0, 6);
	const num = Number.parseInt(full, 16);
	if (Number.isNaN(num)) return [0, 0, 0];
	return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function rgba(hex: string, alpha: number): string {
	const [r, g, b] = hexToRgb(hex);
	return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function relativeLuminance(hex: string): number {
	const [r, g, b] = hexToRgb(hex).map((v) => {
		const s = v / 255;
		return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
}

export function contrastRatio(hex1: string, hex2: string): number {
	const l1 = relativeLuminance(hex1);
	const l2 = relativeLuminance(hex2);
	const lighter = Math.max(l1, l2);
	const darker = Math.min(l1, l2);
	return (lighter + 0.05) / (darker + 0.05);
}

export function wcagGrade(ratio: number): "AAA" | "AA" | "Large" | "Fail" {
	if (ratio >= 7) return "AAA";
	if (ratio >= 4.5) return "AA";
	if (ratio >= 3) return "Large";
	return "Fail";
}

function mixHex(hex1: string, hex2: string, weight1: number): string {
	const [r1, g1, b1] = hexToRgb(hex1);
	const [r2, g2, b2] = hexToRgb(hex2);
	const w2 = 1 - weight1;
	const toHex = (n: number) => Math.round(n).toString(16).padStart(2, "0");
	return `#${toHex(r1 * weight1 + r2 * w2)}${toHex(g1 * weight1 + g2 * w2)}${toHex(b1 * weight1 + b2 * w2)}`;
}

export function bestOnColor(bgHex: string): string {
	const cDark = contrastRatio(bgHex, "#090c11");
	const cLight = contrastRatio(bgHex, "#ffffff");
	return cDark >= cLight ? "#090c11" : "#ffffff";
}

const SHADOW_MAP: Record<
	ShadowLevel,
	{ dark: [string, string, string, string]; light: [string, string, string, string] }
> = {
	flat: {
		dark: ["none", "none", "none", "none"],
		light: ["none", "none", "none", "none"],
	},
	subtle: {
		dark: [
			"0 1px 2px rgba(0,0,0,0.22)",
			"0 1px 4px rgba(0,0,0,0.28)",
			"0 4px 12px rgba(0,0,0,0.34)",
			"0 10px 24px rgba(0,0,0,0.45)",
		],
		light: [
			"0 1px 2px rgba(15,23,42,0.03)",
			"0 1px 3px rgba(15,23,42,0.05)",
			"0 4px 10px rgba(15,23,42,0.06)",
			"0 10px 24px rgba(15,23,42,0.09)",
		],
	},
	elevated: {
		dark: [
			"0 1px 2px rgba(0,0,0,0.28), inset 0 1px 0 rgba(255,255,255,0.025)",
			"0 3px 8px rgba(0,0,0,0.42), inset 0 1px 0 rgba(255,255,255,0.045)",
			"0 8px 20px rgba(0,0,0,0.56), inset 0 1px 0 rgba(255,255,255,0.065)",
			"0 18px 44px rgba(0,0,0,0.72), 0 4px 12px rgba(0,0,0,0.45), inset 0 1px 0 rgba(255,255,255,0.085)",
		],
		light: [
			"0 1px 2px rgba(15,23,42,0.04)",
			"0 2px 6px rgba(15,23,42,0.07), 0 1px 2px rgba(15,23,42,0.04)",
			"0 8px 18px rgba(15,23,42,0.11), 0 3px 6px rgba(15,23,42,0.05)",
			"0 20px 42px rgba(15,23,42,0.16), 0 6px 14px rgba(15,23,42,0.08)",
		],
	},
	deep: {
		dark: [
			"0 2px 4px rgba(0,0,0,0.48)",
			"0 6px 16px rgba(0,0,0,0.58), inset 0 1px 0 rgba(255,255,255,0.07)",
			"0 14px 32px rgba(0,0,0,0.72), inset 0 1px 0 rgba(255,255,255,0.07)",
			"0 24px 56px rgba(0,0,0,0.82), inset 0 1px 0 rgba(255,255,255,0.07)",
		],
		light: [
			"0 2px 4px rgba(15,23,42,0.07)",
			"0 4px 10px rgba(15,23,42,0.09)",
			"0 12px 28px rgba(15,23,42,0.14)",
			"0 22px 48px rgba(15,23,42,0.2)",
		],
	},
};

const SEMANTIC_KEYS = [
	"accent",
	"running",
	"verifying",
	"approval",
	"succeeded",
	"failed",
	"interrupted",
	"neutral",
] as const;

const STUDIO_VAR_NAMES = [
	"--vf-bg",
	"--vf-surface",
	"--vf-surface-elevated",
	"--vf-surface-hover",
	"--vf-surface-sunken",
	"--vf-text",
	"--vf-text-secondary",
	"--vf-text-muted",
	"--vf-text-subtle",
	"--vf-border-subtle",
	"--vf-border",
	"--vf-border-strong",
	"--vf-radius-sm",
	"--vf-radius-md",
	"--vf-radius-lg",
	"--vf-shadow-xs",
	"--vf-shadow-sm",
	"--vf-shadow-md",
	"--vf-shadow-lg",
	"--vf-c-topbar-height",
	"--vf-c-sidebar-width",
	"--vf-on-accent",
	"--vf-on-approval",
	"--vf-focus-ring",
	"--vf-approval-tint",
	"--vf-failed-tint",
	"--vf-console-bg",
	"--vf-console-fg",
	"--vf-diff-add-bg",
	"--vf-diff-del-bg",
	...SEMANTIC_KEYS.flatMap((k) => [
		`--vf-${k}`,
		`--vf-${k}-fg`,
		`--vf-${k}-bg`,
		`--vf-${k}-border`,
		`--vf-${k}-on`,
		`--vf-${k}-glow`,
	]),
];

export function applyStudioTokens(tokens: StudioTokenSet, theme: "dark" | "light"): void {
	if (typeof document === "undefined") return;
	const root = document.documentElement;
	root.setAttribute("data-theme", theme);

	const set = (name: string, value: string) => root.style.setProperty(name, value);

	set("--vf-bg", tokens.bg);
	set("--vf-surface", tokens.surface);
	set("--vf-surface-elevated", tokens.surfaceElevated);
	set("--vf-surface-hover", tokens.surfaceHover);
	set("--vf-surface-sunken", tokens.surfaceSunken);
	set("--vf-text", tokens.text);
	set("--vf-text-secondary", tokens.textSecondary);
	set("--vf-text-muted", tokens.textMuted);
	set("--vf-text-subtle", tokens.textSubtle);
	set("--vf-console-bg", tokens.surfaceSunken);
	set("--vf-console-fg", tokens.textSecondary);

	const borderBase = theme === "dark" ? "#94a3b8" : "#0f172a";
	set("--vf-border-subtle", rgba(borderBase, Math.max(0.04, tokens.borderAlpha * 0.55)));
	set("--vf-border", rgba(borderBase, tokens.borderAlpha));
	set("--vf-border-strong", rgba(borderBase, Math.min(0.45, tokens.borderAlpha * 1.75)));

	set("--vf-radius-sm", `${tokens.radiusSm}px`);
	set("--vf-radius-md", `${tokens.radiusMd}px`);
	set("--vf-radius-lg", `${tokens.radiusLg}px`);
	set("--vf-c-topbar-height", `${tokens.topbarHeight}px`);
	set("--vf-c-sidebar-width", `${tokens.sidebarWidth}px`);

	const shadows = SHADOW_MAP[tokens.shadowLevel][theme];
	set("--vf-shadow-xs", shadows[0]);
	set("--vf-shadow-sm", shadows[1]);
	set("--vf-shadow-md", shadows[2]);
	set("--vf-shadow-lg", shadows[3]);

	for (const key of SEMANTIC_KEYS) {
		const hex = tokens[key];
		const isNeutral = key === "neutral";
		const fg =
			theme === "dark"
				? mixHex(hex, "#ffffff", 0.68)
				: contrastRatio(hex, tokens.surface) >= 4.5
					? hex
					: mixHex(hex, "#000000", 0.72);
		const bgAlpha = isNeutral ? (theme === "dark" ? 0.1 : 0.08) : theme === "dark" ? 0.13 : 0.09;
		const borderAlpha = isNeutral ? 0.22 : theme === "dark" ? 0.34 : 0.28;
		const glowAlpha = isNeutral ? (theme === "dark" ? 0.16 : 0.12) : theme === "dark" ? 0.22 : 0.18;
		set(`--vf-${key}`, hex);
		set(`--vf-${key}-fg`, fg);
		set(`--vf-${key}-bg`, rgba(hex, bgAlpha));
		set(`--vf-${key}-border`, rgba(hex, borderAlpha));
		set(`--vf-${key}-on`, bestOnColor(hex));
		set(`--vf-${key}-glow`, rgba(hex, glowAlpha));
	}

	set("--vf-on-accent", bestOnColor(tokens.accent));
	set("--vf-on-approval", bestOnColor(tokens.approval));
	set("--vf-focus-ring", tokens.accent);
	set("--vf-approval-tint", rgba(tokens.approval, theme === "dark" ? 0.14 : 0.1));
	set("--vf-failed-tint", rgba(tokens.failed, theme === "dark" ? 0.13 : 0.08));
	set("--vf-diff-add-bg", rgba(tokens.succeeded, 0.12));
	set("--vf-diff-del-bg", rgba(tokens.failed, 0.12));
}

export function clearStudioTokens(): void {
	if (typeof document === "undefined") return;
	const root = document.documentElement;
	for (const name of STUDIO_VAR_NAMES) {
		root.style.removeProperty(name);
	}
}

export function buildReviewReport(
	presetLabel: string,
	theme: "dark" | "light",
	tokens: StudioTokenSet,
	baseTokens: StudioTokenSet,
	reviews: Record<string, SectionReview>,
	sectionTitles: Record<string, string>,
): string {
	const diffs: string[] = [];
	const keys = Object.keys(tokens) as Array<keyof StudioTokenSet>;
	for (const k of keys) {
		if (tokens[k] !== baseTokens[k]) {
			diffs.push(`- ${k}: ${String(baseTokens[k])} -> ${String(tokens[k])}`);
		}
	}

	const flagged = Object.entries(reviews).filter(([, r]) => r.status === "fix" || r.note.trim());
	const lines: string[] = [
		`# V-Flow Design Studio Review (${presetLabel} · ${theme})`,
		"",
		"## Modified Tokens",
		...(diffs.length > 0 ? diffs : ["- None (using base preset values)"]),
		"",
		"## Section Feedback",
		...(flagged.length > 0
			? flagged.map(
					([id, r]) =>
						`- [${r.status.toUpperCase()}] **${sectionTitles[id] ?? id}**${r.note.trim() ? `: ${r.note.trim()}` : ""}`,
				)
			: ["- All reviewed sections marked OK or pending"]),
	];
	return lines.join("\n");
}
