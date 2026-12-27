import type { CatalogTier } from "./StudioSection.js";

export interface CatalogSectionMeta {
	id: string;
	tier: CatalogTier;
	label: string;
	title: string;
}

export const CATALOG_SECTIONS: CatalogSectionMeta[] = [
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

export const TIER_FILTERS: Array<{ id: CatalogTier | "all"; label: string }> = [
	{ id: "all", label: "Todo (16)" },
	{ id: "tokens", label: "0. Tokens (4)" },
	{ id: "atoms", label: "1. Átomos (5)" },
	{ id: "molecules", label: "2. Moléculas (3)" },
	{ id: "organisms", label: "3. Organismos (3)" },
	{ id: "composites", label: "4. Compuestos (1)" },
];
