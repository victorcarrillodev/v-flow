import type { Approval, Project } from "@vflow/api-client";
import { ActionButton, Kbd, type Locale, SelectInput, t, VFlowBrandMark } from "@vflow/ui";
import {
	FolderGit2,
	Globe,
	Moon,
	PanelLeft,
	Radio,
	Search,
	ShieldAlert,
	Sun,
	WifiOff,
} from "lucide-react";

interface AppTopbarProps {
	locale: Locale;
	theme: "dark" | "light";
	wsState: "connecting" | "open" | "closed";
	selectedProjectId: string;
	projects: Project[];
	approvals: Approval[];
	onToggleSidebar: () => void;
	onSelectProject: (id: string) => void;
	onOpenApprovals: (id: string | null) => void;
	onOpenPalette: () => void;
	onToggleTheme: () => void;
	onToggleLocale: () => void;
}

export function AppTopbar({
	locale,
	theme,
	wsState,
	selectedProjectId,
	projects,
	approvals,
	onToggleSidebar,
	onSelectProject,
	onOpenApprovals,
	onOpenPalette,
	onToggleTheme,
	onToggleLocale,
}: AppTopbarProps) {
	const wsLabel =
		wsState === "open"
			? t(locale, "ws_connected")
			: wsState === "connecting"
				? t(locale, "ws_connecting")
				: t(locale, "ws_disconnected");
	const wsColorVar =
		wsState === "open"
			? "var(--vf-succeeded)"
			: wsState === "connecting"
				? "var(--vf-approval)"
				: "var(--vf-failed)";
	const wsBgVar =
		wsState === "open"
			? "var(--vf-succeeded-bg)"
			: wsState === "connecting"
				? "var(--vf-approval-bg)"
				: "var(--vf-failed-bg)";
	const wsBorderVar =
		wsState === "open"
			? "var(--vf-succeeded-border)"
			: wsState === "connecting"
				? "var(--vf-approval-border)"
				: "var(--vf-failed-border)";

	return (
		<header
			className="flex shrink-0 items-center justify-between gap-2 px-3"
			style={{
				height: "var(--vf-c-topbar-height)",
				background: "var(--vf-surface)",
				borderBottom: "1px solid var(--vf-border)",
			}}
		>
			<div className="flex min-w-0 items-center gap-2.5">
				<button
					type="button"
					onClick={onToggleSidebar}
					aria-label={t(locale, "collapse_sidebar")}
					className="vf-btn vf-btn-ghost p-1.5"
					style={{ color: "var(--vf-text-muted)" }}
				>
					<PanelLeft size={16} aria-hidden="true" />
				</button>
				<div className="flex items-center gap-2">
					<VFlowBrandMark size={22} />
					<span className="text-base font-bold tracking-tight whitespace-nowrap">
						{t(locale, "brand")}
					</span>
				</div>
				<span
					aria-hidden="true"
					className="hidden h-4 w-px sm:inline-block"
					style={{ background: "var(--vf-border)" }}
				/>
				<div className="flex items-center gap-1.5">
					<FolderGit2
						size={13}
						aria-hidden="true"
						className="hidden shrink-0 sm:inline"
						style={{ color: "var(--vf-text-muted)" }}
					/>
					<SelectInput
						aria-label={t(locale, "active_project")}
						value={selectedProjectId}
						onChange={(e) => onSelectProject(e.target.value)}
						className="vf-mono max-w-48 py-1 text-sm"
					>
						<option value="">{t(locale, "all_projects")}</option>
						{projects.map((p) => (
							<option key={p.id} value={p.id}>
								{p.name}
							</option>
						))}
					</SelectInput>
				</div>
			</div>

			<div className="flex shrink-0 items-center gap-2">
				<span
					role="status"
					title={wsLabel}
					className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium"
					style={{
						background: wsBgVar,
						border: `1px solid ${wsBorderVar}`,
						color: wsColorVar,
					}}
				>
					{wsState === "closed" ? (
						<WifiOff size={11} aria-hidden="true" />
					) : (
						<Radio
							size={11}
							aria-hidden="true"
							className={wsState === "connecting" ? "animate-pulse" : ""}
						/>
					)}
					<span className="sr-only sm:not-sr-only">{wsLabel}</span>
				</span>

				{approvals.length > 0 && (
					<ActionButton
						variant="amber"
						size="sm"
						icon={<ShieldAlert size={13} aria-hidden="true" />}
						ariaLabel={`${approvals.length} ${t(locale, "kpi_approvals")}`}
						onClick={() => onOpenApprovals(approvals[0]?.id ?? null)}
					>
						<span className="vf-tabular">{approvals.length}</span>
					</ActionButton>
				)}

				<button
					type="button"
					aria-label={`${t(locale, "search_palette")} (Ctrl+K)`}
					onClick={onOpenPalette}
					className="vf-btn vf-btn-default px-2.5 py-1 text-xs"
					style={{ color: "var(--vf-text-muted)" }}
				>
					<Search size={12} aria-hidden="true" />
					<span className="hidden sm:inline">Ctrl+K</span>
					<Kbd className="sm:hidden">⌘K</Kbd>
				</button>

				<ActionButton
					size="sm"
					icon={
						theme === "dark" ? (
							<Sun size={13} aria-hidden="true" />
						) : (
							<Moon size={13} aria-hidden="true" />
						)
					}
					onClick={onToggleTheme}
				>
					{t(locale, "toggle_theme")}
				</ActionButton>
				<ActionButton
					size="sm"
					icon={<Globe size={13} aria-hidden="true" />}
					ariaLabel={t(locale, "switch_lang")}
					onClick={onToggleLocale}
				>
					{t(locale, "toggle_lang")}
				</ActionButton>
			</div>
		</header>
	);
}
