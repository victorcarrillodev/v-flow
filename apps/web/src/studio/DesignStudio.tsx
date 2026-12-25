import {
	ActionButton,
	type CommandItem,
	CommandPalette,
	type Locale,
	ModalDialog,
	SlideDrawer,
	StatusBadge,
	Toaster,
	toast,
	VFlowBrandMark,
} from "@vflow/ui";
import { Copy, ExternalLink, Layers, Palette, ShieldAlert, Sparkles } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { DeleteProjectModal, DirectoryExplorerModal } from "../components/ProjectModals.js";
import { CreateTaskModal, IntegrateRunModal } from "../components/TaskModals.js";
import { AtomSections } from "./AtomSections.js";
import { CompositeSections } from "./CompositeSections.js";
import { FoundationsSections } from "./FoundationsSections.js";
import { MoleculeSections } from "./MoleculeSections.js";
import { OrganismSections } from "./OrganismSections.js";
import type { CatalogTier } from "./StudioSection.js";
import { MOCK_AGENTS, MOCK_APPROVALS, MOCK_DIRECTORIES, MOCK_PROJECTS } from "./studioFixtures.js";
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

interface CatalogSectionMeta {
	id: string;
	tier: CatalogTier;
	label: string;
	title: string;
}

const CATALOG_SECTIONS: CatalogSectionMeta[] = [
	{
		id: "tokens-surfaces",
		tier: "tokens",
		label: "Superficies",
		title: "1. Superficies, Texto, Bordes & Diff",
	},
	{
		id: "tokens-semantic",
		tier: "tokens",
		label: "Rampas",
		title: "2. Rampas Semánticas de 6 Partes",
	},
	{
		id: "tokens-geometry",
		tier: "tokens",
		label: "Geometría",
		title: "3. Espaciado, Radios, Sombras & Motion",
	},
	{
		id: "tokens-typography",
		tier: "tokens",
		label: "Tipografía",
		title: "4. Marca & Escala Tipográfica",
	},
	{
		id: "atoms-icons",
		tier: "atoms",
		label: "Iconos",
		title: "5. Iconografía Semántica & IconWell",
	},
	{ id: "atoms-buttons", tier: "atoms", label: "Botones", title: "6. ActionButton & Kbd" },
	{ id: "atoms-badges", tier: "atoms", label: "Badges", title: "7. StatusBadge & Chips" },
	{ id: "atoms-forms", tier: "atoms", label: "Forms", title: "8. Controles de Formulario" },
	{
		id: "atoms-feedback",
		tier: "atoms",
		label: "Feedback",
		title: "9. Tooltip, Skeleton, Empty & Error",
	},
	{
		id: "molecules-surfaces",
		tier: "molecules",
		label: "Cards/KPI",
		title: "10. PageHeader, StatCard & .vf-card",
	},
	{
		id: "molecules-overlays",
		tier: "molecules",
		label: "Overlays",
		title: "11. Overlays, Modales & Toasts",
	},
	{
		id: "molecules-data",
		tier: "molecules",
		label: "Tablas/Banners",
		title: "12. Tablas & Callouts Semánticos",
	},
	{
		id: "organisms-shell",
		tier: "organisms",
		label: "App Shell",
		title: "13. AppTopbar & Sidebar",
	},
	{
		id: "organisms-run-monitor",
		tier: "organisms",
		label: "Run Monitor",
		title: "14. RunDetailsPanels (Logs/Diff/Verify)",
	},
	{
		id: "organisms-workflow",
		tier: "organisms",
		label: "Workflow",
		title: "15. Workflow Designer (10 Nodos + Canvas)",
	},
	{
		id: "composites-views",
		tier: "composites",
		label: "Vistas",
		title: "16. Tarjetas Compuestas de las 7 Vistas",
	},
];

const TIER_FILTERS: Array<{ id: CatalogTier | "all"; label: string }> = [
	{ id: "all", label: "Todo (16)" },
	{ id: "tokens", label: "0. Tokens (4)" },
	{ id: "atoms", label: "1. Átomos (5)" },
	{ id: "molecules", label: "2. Moléculas (3)" },
	{ id: "organisms", label: "3. Organismos (3)" },
	{ id: "composites", label: "4. Compuestos (1)" },
];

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
	const [integrateTarget, setIntegrateTarget] = useState("main");

	useEffect(() => {
		applyStudioTokens(tokens, theme);
	}, [tokens, theme]);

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
		toast.info(`Preset aplicado: ${nextPreset.label}`);
	};

	const handleToggleTheme = () => {
		const nextTheme = theme === "dark" ? "light" : "dark";
		setTheme(nextTheme);
		if (basePreset) setTokens(basePreset[nextTheme]);
	};

	const handleChangeToken = <K extends keyof StudioTokenSet>(key: K, value: StudioTokenSet[K]) => {
		setTokens((prev) => ({ ...prev, [key]: value }));
	};

	const handleReset = () => {
		const initial = STUDIO_PRESETS[0];
		setPresetId("obsidian");
		if (initial) setTokens(initial.dark);
		setTheme("dark");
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

			{/* Generic Overlays */}
			<ModalDialog
				open={modalOpen}
				onOpenChange={setModalOpen}
				icon={<Palette size={15} />}
				title="ModalDialog en vivo"
				description="Comprueba el backdrop blur, sombra elevada, contraste y cierre con Escape."
			>
				<div className="flex flex-col gap-3 text-[15px]">
					<p className="m-0" style={{ color: "var(--vf-text-secondary)" }}>
						Todos los diálogos de V-Flow heredan automáticamente los tokens activos del Studio.
					</p>
					<div className="flex justify-end gap-2">
						<ActionButton onClick={() => setModalOpen(false)}>Cerrar</ActionButton>
						<ActionButton
							variant="primary"
							icon={<Sparkles size={13} />}
							onClick={() => {
								setModalOpen(false);
								toast.success("Acción confirmada desde ModalDialog");
							}}
						>
							Confirmar
						</ActionButton>
					</div>
				</div>
			</ModalDialog>

			<SlideDrawer
				open={drawerOpen}
				onOpenChange={setDrawerOpen}
				icon={<ShieldAlert size={15} />}
				tone="approval"
				title="SlideDrawer de Aprobación"
				description="Vista previa en tiempo real del cajón lateral de gates humanos."
			>
				<div className="flex flex-col gap-3 text-[15px]">
					<div className="vf-card p-3">
						<div className="flex items-center justify-between">
							<span className="vf-mono font-semibold">integration</span>
							<StatusBadge status="needs_approval" />
						</div>
						<p className="mt-2 mb-0" style={{ color: "var(--vf-text-secondary)" }}>
							Ejemplo de gate humano pendiente antes de integrar cambios en main.
						</p>
					</div>
					<ActionButton variant="success" onClick={() => setDrawerOpen(false)}>
						Cerrar Drawer
					</ActionButton>
				</div>
			</SlideDrawer>

			{/* Real Domain Modals */}
			<DirectoryExplorerModal
				open={dirModalOpen}
				onOpenChange={setDirModalOpen}
				locale={locale}
				browsePath={browsePath}
				onBrowsePathChange={setBrowsePath}
				dirData={MOCK_DIRECTORIES}
				isLoading={false}
				error={null}
				onSelectFolder={(chosen) => toast.success(`Carpeta seleccionada: ${chosen}`)}
			/>

			<DeleteProjectModal
				open={deleteModalOpen}
				onClose={() => setDeleteModalOpen(false)}
				locale={locale}
				loading={false}
				onConfirm={() => {
					setDeleteModalOpen(false);
					toast.info("Confirmación simulada de DeleteProjectModal");
				}}
			/>

			<CreateTaskModal
				open={taskModalOpen}
				onOpenChange={setTaskModalOpen}
				locale={locale}
				projects={MOCK_PROJECTS}
				projectId={taskProjId}
				onProjectChange={setTaskProjId}
				agents={MOCK_AGENTS}
				title={taskTitle}
				onTitleChange={setTaskTitle}
				agentId={taskAgent}
				onAgentChange={setTaskAgent}
				prompt={taskPrompt}
				onPromptChange={setTaskPrompt}
				loading={false}
				onSubmit={() => {
					setTaskModalOpen(false);
					toast.success(`Tarea simulada: ${taskTitle}`);
				}}
			/>

			<IntegrateRunModal
				open={integrateModalOpen}
				onOpenChange={setIntegrateModalOpen}
				locale={locale}
				mode={integrateMode}
				onModeChange={setIntegrateMode}
				approvedGates={
					integrateWithGate
						? [MOCK_APPROVALS[1]].filter((x): x is NonNullable<typeof x> => Boolean(x))
						: []
				}
				approvalId={integrateApprovalId}
				onApprovalIdChange={setIntegrateApprovalId}
				targetBranch={integrateTarget}
				onTargetBranchChange={setIntegrateTarget}
				requestingApproval={false}
				onRequestApproval={() => toast.info("Gate de integración solicitado (simulado)")}
				integrating={false}
				onIntegrate={() => {
					setIntegrateModalOpen(false);
					toast.success(`Integración simulada (${integrateMode})`);
				}}
			/>

			<CommandPalette
				open={paletteOpen}
				onClose={() => setPaletteOpen(false)}
				items={paletteItems}
				placeholder="Saltar a cualquier sección del catálogo..."
			/>
			<Toaster />
		</div>
	);
}
