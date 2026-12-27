import { type Locale, t } from "@vflow/ui";
import { Panel as FlowPanel, useReactFlow, useViewport } from "@xyflow/react";
import { LayoutGrid, Map as MapIcon, Maximize2, Minus, Plus } from "lucide-react";

export function CanvasToolbar({
	locale,
	showMiniMap,
	onToggleMiniMap,
	onAutoLayout,
}: {
	locale: Locale;
	showMiniMap: boolean;
	onToggleMiniMap: () => void;
	onAutoLayout?: () => void;
}) {
	const { zoomIn, zoomOut, fitView } = useReactFlow();
	const { zoom } = useViewport();
	const btnStyle = {
		color: "var(--vf-text-secondary)",
	};

	return (
		<FlowPanel position="top-right" className="m-2.5">
			<div
				className="flex items-center gap-0.5 rounded-lg p-1"
				style={{
					background: "var(--vf-surface)",
					border: "1px solid var(--vf-border)",
					boxShadow: "var(--vf-shadow-sm)",
				}}
			>
				<button
					type="button"
					title={t(locale, "wf_zoom_out")}
					aria-label={t(locale, "wf_zoom_out")}
					onClick={() => void zoomOut({ duration: 180 })}
					className="flex h-7 w-7 cursor-pointer items-center justify-center rounded hover:bg-[var(--vf-surface-hover)]"
					style={btnStyle}
				>
					<Minus size={13} aria-hidden="true" />
				</button>
				<button
					type="button"
					title={t(locale, "wf_fit_view")}
					aria-label={t(locale, "wf_fit_view")}
					onClick={() => void fitView({ padding: 0.08, duration: 220, maxZoom: 1 })}
					className="vf-mono cursor-pointer rounded px-1.5 py-1 text-[11px] font-semibold hover:bg-[var(--vf-surface-hover)]"
					style={{ color: "var(--vf-text)" }}
				>
					{Math.round(zoom * 100)}%
				</button>
				<button
					type="button"
					title={t(locale, "wf_zoom_in")}
					aria-label={t(locale, "wf_zoom_in")}
					onClick={() => void zoomIn({ duration: 180 })}
					className="flex h-7 w-7 cursor-pointer items-center justify-center rounded hover:bg-[var(--vf-surface-hover)]"
					style={btnStyle}
				>
					<Plus size={13} aria-hidden="true" />
				</button>
				<span
					aria-hidden="true"
					className="mx-0.5 h-4 w-px"
					style={{ background: "var(--vf-border)" }}
				/>
				<button
					type="button"
					title={t(locale, "wf_fit_view")}
					aria-label={t(locale, "wf_fit_view")}
					onClick={() => void fitView({ padding: 0.08, duration: 220, maxZoom: 1 })}
					className="flex h-7 w-7 cursor-pointer items-center justify-center rounded hover:bg-[var(--vf-surface-hover)]"
					style={btnStyle}
				>
					<Maximize2 size={13} aria-hidden="true" />
				</button>
				{onAutoLayout && (
					<button
						type="button"
						title={t(locale, "auto_layout")}
						aria-label={t(locale, "auto_layout")}
						onClick={onAutoLayout}
						className="flex h-7 w-7 cursor-pointer items-center justify-center rounded hover:bg-[var(--vf-surface-hover)]"
						style={btnStyle}
					>
						<LayoutGrid size={13} aria-hidden="true" />
					</button>
				)}
				<button
					type="button"
					title={t(locale, "wf_toggle_minimap")}
					aria-label={t(locale, "wf_toggle_minimap")}
					aria-pressed={showMiniMap}
					onClick={onToggleMiniMap}
					className="flex h-7 w-7 cursor-pointer items-center justify-center rounded hover:bg-[var(--vf-surface-hover)]"
					style={{
						background: showMiniMap ? "var(--vf-accent-bg)" : undefined,
						color: showMiniMap ? "var(--vf-accent-fg)" : "var(--vf-text-muted)",
					}}
				>
					<MapIcon size={13} aria-hidden="true" />
				</button>
			</div>
		</FlowPanel>
	);
}
