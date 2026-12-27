import {
	ActionButton,
	type CommandItem,
	type Locale,
	StatusBadge,
	toast,
	VFlowBrandMark,
} from "@vflow/ui";
import { Copy, ExternalLink, Layers } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { AtomSections } from "./AtomSections.js";
import { CompositeSections } from "./CompositeSections.js";
import { CATALOG_SECTIONS, TIER_FILTERS } from "./catalogMeta.js";
import { FoundationsSections } from "./FoundationsSections.js";
import { MoleculeSections } from "./MoleculeSections.js";
import { OrganismSections } from "./OrganismSections.js";
import { StudioModalsHost } from "./StudioModalsHost.js";
import type { CatalogTier } from "./StudioSection.js";
import { MOCK_APPROVALS, MOCK_DIRECTORIES, MOCK_PROJECTS } from "./studioFixtures.js";
import { TokenInspector } from "./TokenInspector.js";
import {
	applyStudioTokens,
	buildReviewReport,
	clearStudioTokens,
	type SectionReview,
	STUDIO_PRESETS,
	type StudioTokenSet,
} from "./tokenPresets.js";

function tokensFallback(): StudioTokenSet {
	const first = STUDIO_PRESETS[0];
	if (first) return first.dark;
	throw new Error("STUDIO_PRESETS cannot be empty");
}

export function DesignStudio() {
	const [presetId, setPresetId] = useState<string>("obsidian");
	const [theme, setTheme] = useState<"dark" | "light">("dark");
	const [locale, setLocale] = useState<Locale>("es");
	const [activeTier, setActiveTier] = useState<CatalogTier | "all">("all");
	const basePreset = useMemo(
		() => STUDIO_PRESETS.find((p) => p.id === presetId) ?? STUDIO_PRESETS[0],
		[presetId],
	);
	const baseTokens = basePreset ? basePreset[theme] : tokensFallback();
	const [tokens, setTokens] = useState<StudioTokenSet>(baseTokens);
	const [reviews, setReviews] = useState<Record<string, SectionReview>>({});

	// Generic & domain modal states
	const [modalOpen, setModalOpen] = useState(false);
	const [drawerOpen, setDrawerOpen] = useState(false);
	const [paletteOpen, setPaletteOpen] = useState(false);
	const [dirModalOpen, setDirModalOpen] = useState(false);
	const [browsePath, setBrowsePath] = useState(MOCK_DIRECTORIES.current_path);
	const [deleteModalOpen, setDeleteModalOpen] = useState(false);
	const [taskModalOpen, setTaskModalOpen] = useState(false);
	const [taskProjId, setTaskProjId] = useState(MOCK_PROJECTS[0]?.id ?? "");
	const [taskTitle, setTaskTitle] = useState("Audit design tokens");
	const [taskAgent, setTaskAgent] = useState("mock");
	const [taskPrompt, setTaskPrompt] = useState(
		"Verify contrast ratios across dark and light modes.",
	);
	const [integrateModalOpen, setIntegrateModalOpen] = useState(false);
	const [integrateWithGate, setIntegrateWithGate] = useState(true);
	const [integrateMode, setIntegrateMode] = useState<
		"merge" | "cherry_pick" | "patch" | "pr_branch"
	>("merge");
	const [integrateApprovalId, setIntegrateApprovalId] = useState(MOCK_APPROVALS[1]?.id ?? "");
	const [hasTokenOverrides, setHasTokenOverrides] = useState(false);
	const [integrateTarget, setIntegrateTarget] = useState("main");

	useEffect(() => {
		if (typeof document !== "undefined") {
			document.documentElement.setAttribute("data-theme", theme);
		}
		if (hasTokenOverrides) {
			applyStudioTokens(tokens, theme);
		}
	}, [hasTokenOverrides, tokens, theme]);

	useEffect(() => {
		const onKeyDown = (e: KeyboardEvent) => {
			if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
				e.preventDefault();
				setPaletteOpen((v) => !v);
			}
		};
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, []);

	const sectionTitles = useMemo(
		() => Object.fromEntries(CATALOG_SECTIONS.map((s) => [s.id, s.title])),
		[],
	);

	const handleSelectPreset = (id: string) => {
		const nextPreset = STUDIO_PRESETS.find((p) => p.id === id);
		if (!nextPreset) return;
		setPresetId(id);
		setTokens(nextPreset[theme]);
		setHasTokenOverrides(id !== "obsidian");
		toast.info(`Preset aplicado: ${nextPreset.label}`);
	};

	const handleToggleTheme = () => {
		const nextTheme = theme === "dark" ? "light" : "dark";
		setTheme(nextTheme);
		if (basePreset) setTokens(basePreset[nextTheme]);
	};

	const handleChangeToken = <K extends keyof StudioTokenSet>(key: K, value: StudioTokenSet[K]) => {
		setHasTokenOverrides(true);
		setTokens((prev) => ({ ...prev, [key]: value }));
	};

	const handleReset = () => {
		const initial = STUDIO_PRESETS[0];
		setPresetId("obsidian");
		if (initial) setTokens(initial.dark);
		setTheme("dark");
		setHasTokenOverrides(false);
		setReviews({});
		clearStudioTokens();
		toast.info("Tokens restaurados al estándar del repositorio");
	};

	const handleCopyReport = async () => {
		const report = buildReviewReport(
			basePreset?.label ?? presetId,
			theme,
			tokens,
			baseTokens,
			reviews,
			sectionTitles,
		);
		try {
			await navigator.clipboard.writeText(report);
			toast.success("Reporte copiado al portapapeles");
		} catch {
			toast.warning("No se pudo copiar automáticamente; revisa permisos del navegador.");
		}
	};

	const handleChangeReview = (id: string, next: SectionReview) =>
		setReviews((prev) => ({ ...prev, [id]: next }));

	const fixCount = Object.values(reviews).filter((r) => r.status === "fix").length;
	const okCount = Object.values(reviews).filter((r) => r.status === "ok").length;
	const reviewedCount = okCount + fixCount;

	const visibleJumpLinks = useMemo(
		() =>
			activeTier === "all"
				? CATALOG_SECTIONS
				: CATALOG_SECTIONS.filter((s) => s.tier === activeTier),
		[activeTier],
	);

	const paletteItems: CommandItem[] = CATALOG_SECTIONS.map((item) => ({
		id: `sec-${item.id}`,
		label: item.title,
		group: item.tier.toUpperCase(),
		icon: <Layers size={14} />,
		onSelect: () => {
			if (activeTier !== "all" && activeTier !== item.tier) {
				setActiveTier("all");
			}
			requestAnimationFrame(() => {
				document.getElementById(item.id)?.scrollIntoView({ behavior: "smooth" });
			});
		},
	}));

	const showTier = (tier: CatalogTier) => activeTier === "all" || activeTier === tier;

	return (
		<div className="min-h-screen" style={{ background: "var(--vf-bg)", color: "var(--vf-text)" }}>
			<header
				className="sticky top-0 z-40 flex items-center justify-between gap-3 px-4"
				style={{
					height: "var(--vf-c-topbar-height)",
					background: "var(--vf-surface)",
					borderBottom: "1px solid var(--vf-border)",
				}}
			>
				<div className="flex min-w-0 items-center gap-2.5">
					<VFlowBrandMark size={22} />
					<span className="text-base font-bold tracking-tight whitespace-nowrap">
						V-Flow Design Studio
					</span>
					<StatusBadge status="running" label="Live HMR" />
					<span
						className="vf-mono vf-tabular hidden text-xs sm:inline"
						style={{ color: "var(--vf-text-muted)" }}
					>
						{reviewedCount}/{CATALOG_SECTIONS.length} revisadas
					</span>
					{okCount > 0 && <StatusBadge status="succeeded" label={`${okCount} OK`} />}
					{fixCount > 0 && <StatusBadge status="needs_approval" label={`${fixCount} corregir`} />}
				</div>

				<div className="flex shrink-0 items-center gap-2">
					<ActionButton
						size="sm"
						variant="primary"
						icon={<Copy size={12} />}
						onClick={() => void handleCopyReport()}
					>
						Copiar reporte
					</ActionButton>
					<a href="/" className="vf-btn vf-btn-default px-3 py-1.5 text-[13.5px] no-underline">
						<ExternalLink size={12} aria-hidden="true" />
						<span>App</span>
					</a>
				</div>
			</header>

			<div className="flex flex-col lg:flex-row">
				<TokenInspector
					presetId={presetId}
					theme={theme}
					locale={locale}
					tokens={tokens}
					onSelectPreset={handleSelectPreset}
					onToggleTheme={handleToggleTheme}
					onToggleLocale={() => setLocale((l) => (l === "es" ? "en" : "es"))}
					onChangeToken={handleChangeToken}
					onCopyReport={() => void handleCopyReport()}
					onReset={handleReset}
				/>

				<main className="vf-canvas-shell min-w-0 flex-1 p-4 md:p-6">
					<div className="flex w-full flex-col gap-5">
						{/* Tier Filter & Quick Jump Bar */}
						<section
							className="vf-panel flex flex-col gap-2.5 p-3"
							aria-label="Navegación del catálogo"
						>
							<div className="flex flex-wrap items-center gap-1.5">
								{TIER_FILTERS.map((tf) => (
									<ActionButton
										key={tf.id}
										size="sm"
										variant={activeTier === tf.id ? "primary" : "default"}
										onClick={() => setActiveTier(tf.id)}
									>
										{tf.label}
									</ActionButton>
								))}
							</div>
							<div
								className="flex flex-wrap gap-1 border-t pt-2"
								style={{ borderColor: "var(--vf-border-subtle)" }}
							>
								{visibleJumpLinks.map((sec) => (
									<a
										key={sec.id}
										href={`#${sec.id}`}
										className="vf-btn vf-btn-ghost px-2.5 py-1 text-[13px] no-underline"
									>
										{sec.label}
									</a>
								))}
							</div>
						</section>

						{showTier("tokens") && (
							<FoundationsSections
								tokens={tokens}
								reviews={reviews}
								onChangeReview={handleChangeReview}
							/>
						)}
						{showTier("atoms") && (
							<AtomSections locale={locale} reviews={reviews} onChangeReview={handleChangeReview} />
						)}
						{showTier("molecules") && (
							<MoleculeSections
								reviews={reviews}
								onChangeReview={handleChangeReview}
								onOpenModal={() => setModalOpen(true)}
								onOpenDrawer={() => setDrawerOpen(true)}
								onOpenPalette={() => setPaletteOpen(true)}
								onOpenDirModal={() => setDirModalOpen(true)}
								onOpenDeleteModal={() => setDeleteModalOpen(true)}
								onOpenCreateTaskModal={() => setTaskModalOpen(true)}
								onOpenIntegrateModal={(withGate) => {
									setIntegrateWithGate(withGate);
									setIntegrateApprovalId(withGate ? (MOCK_APPROVALS[1]?.id ?? "") : "");
									setIntegrateModalOpen(true);
								}}
							/>
						)}
						{showTier("organisms") && (
							<OrganismSections
								locale={locale}
								theme={theme}
								reviews={reviews}
								onChangeReview={handleChangeReview}
							/>
						)}
						{showTier("composites") && (
							<CompositeSections reviews={reviews} onChangeReview={handleChangeReview} />
						)}
					</div>
				</main>
			</div>

			<StudioModalsHost
				locale={locale}
				modalOpen={modalOpen}
				setModalOpen={setModalOpen}
				drawerOpen={drawerOpen}
				setDrawerOpen={setDrawerOpen}
				dirModalOpen={dirModalOpen}
				setDirModalOpen={setDirModalOpen}
				browsePath={browsePath}
				setBrowsePath={setBrowsePath}
				deleteModalOpen={deleteModalOpen}
				setDeleteModalOpen={setDeleteModalOpen}
				taskModalOpen={taskModalOpen}
				setTaskModalOpen={setTaskModalOpen}
				taskProjId={taskProjId}
				setTaskProjId={setTaskProjId}
				taskTitle={taskTitle}
				setTaskTitle={setTaskTitle}
				taskAgent={taskAgent}
				setTaskAgent={setTaskAgent}
				taskPrompt={taskPrompt}
				setTaskPrompt={setTaskPrompt}
				integrateModalOpen={integrateModalOpen}
				setIntegrateModalOpen={setIntegrateModalOpen}
				integrateMode={integrateMode}
				setIntegrateMode={setIntegrateMode}
				integrateWithGate={integrateWithGate}
				integrateApprovalId={integrateApprovalId}
				setIntegrateApprovalId={setIntegrateApprovalId}
				integrateTarget={integrateTarget}
				setIntegrateTarget={setIntegrateTarget}
				paletteOpen={paletteOpen}
				setPaletteOpen={setPaletteOpen}
				paletteItems={paletteItems}
			/>
		</div>
	);
}
