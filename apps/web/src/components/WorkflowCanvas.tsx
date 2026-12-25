import { getWorkflowNodeTone, type Locale, TONE_VARS, t } from "@vflow/ui";
import type { RFEdge, RFNodeData } from "@vflow/workflow-schema";
import {
	Background,
	BackgroundVariant,
	BaseEdge,
	type Connection,
	ConnectionLineType,
	EdgeLabelRenderer,
	type EdgeProps,
	Panel as FlowPanel,
	getSmoothStepPath,
	MiniMap,
	type Node,
	type OnEdgesChange,
	type OnEdgesDelete,
	type OnNodeDrag,
	type OnNodesChange,
	type OnNodesDelete,
	ReactFlow,
	useReactFlow,
	useViewport,
} from "@xyflow/react";
import { LayoutGrid, Map as MapIcon, Maximize2, Minus, Plus, X } from "lucide-react";
import { type DragEvent, useId, useState } from "react";
import { VFlowNodeCard } from "./WorkflowNodes.js";

function resolveEdgeTone(label: unknown, selected?: boolean) {
	if (selected) return TONE_VARS.accent;
	const text = typeof label === "string" ? label.trim() : "";
	if (/^(passed|approved|true|ok|yes)$/i.test(text)) return TONE_VARS.succeeded;
	if (/^(failed|rejected|false|deny|no|error)$/i.test(text)) return TONE_VARS.failed;
	if (text.length > 0) return TONE_VARS.approval;
	return null;
}

/**
 * Thick directional SmoothStep edge with origin dot, source->target gradient,
 * forward-moving dashes, bold arrowhead, opaque condition pill, and 1-click delete.
 */
export function VFlowEdge({
	id,
	sourceX,
	sourceY,
	targetX,
	targetY,
	sourcePosition,
	targetPosition,
	label,
	selected,
}: EdgeProps) {
	const rawId = useId();
	const safeId = rawId.replace(/[^a-zA-Z0-9_-]/g, "");
	const startMarkerId = `vf-start-${safeId}`;
	const endMarkerId = `vf-end-${safeId}`;
	const gradId = `vf-grad-${safeId}`;
	const { deleteElements } = useReactFlow();
	const [edgePath, labelX, labelY] = getSmoothStepPath({
		sourceX,
		sourceY,
		sourcePosition,
		targetX,
		targetY,
		targetPosition,
		borderRadius: 16,
	});

	const semanticTone = resolveEdgeTone(label, selected);
	const strokeColor = semanticTone ? semanticTone.solid : "var(--vf-text-subtle)";
	const hasLabel = typeof label === "string" && label.trim().length > 0;
	const mainWidth = selected ? 4.5 : 3.5;
	const gradX2 = sourceX === targetX && sourceY === targetY ? targetX + 1 : targetX;

	return (
		<>
			<defs>
				<linearGradient
					id={gradId}
					gradientUnits="userSpaceOnUse"
					x1={sourceX}
					y1={sourceY}
					x2={gradX2}
					y2={targetY}
				>
					<stop offset="0%" stopColor={strokeColor} stopOpacity={selected ? 0.65 : 0.42} />
					<stop offset="55%" stopColor={strokeColor} stopOpacity={selected ? 0.92 : 0.85} />
					<stop offset="100%" stopColor={strokeColor} stopOpacity={1} />
				</linearGradient>
				<marker
					id={startMarkerId}
					viewBox="0 0 12 12"
					refX="2.5"
					refY="6"
					markerWidth="10"
					markerHeight="10"
					markerUnits="userSpaceOnUse"
					orient="auto"
				>
					<circle
						cx="6"
						cy="6"
						r="3.6"
						fill={strokeColor}
						stroke="var(--vf-surface-sunken)"
						strokeWidth="1.5"
					/>
				</marker>
				<marker
					id={endMarkerId}
					viewBox="0 0 16 14"
					refX="15.5"
					refY="7"
					markerWidth="16"
					markerHeight="14"
					markerUnits="userSpaceOnUse"
					orient="auto"
				>
					<path d="M 1 1.5 L 13.5 7 L 1 12.5 L 4.2 7 Z" fill={strokeColor} />
				</marker>
			</defs>
			{/* Surface casing for crisp separation when wires cross */}
			<path
				d={edgePath}
				fill="none"
				stroke="var(--vf-surface-sunken)"
				strokeWidth={selected ? 9 : 7.5}
				strokeLinecap="round"
				strokeLinejoin="round"
			/>
			{selected && (
				<path
					d={edgePath}
					fill="none"
					stroke="var(--vf-accent-glow)"
					strokeWidth={11}
					strokeLinecap="round"
					strokeLinejoin="round"
				/>
			)}
			<BaseEdge
				id={id}
				path={edgePath}
				markerStart={`url(#${startMarkerId})`}
				markerEnd={`url(#${endMarkerId})`}
				interactionWidth={26}
				style={{
					stroke: `url(#${gradId})`,
					strokeWidth: mainWidth,
					strokeLinecap: "round",
					strokeLinejoin: "round",
				}}
			/>
			<path
				d={edgePath}
				fill="none"
				data-edge-direction="forward"
				className="vf-edge-flow-dash"
				stroke={selected ? "var(--vf-surface)" : strokeColor}
				strokeWidth={selected ? 2 : 1.75}
				strokeDasharray="6 18"
				strokeLinecap="round"
				opacity={selected ? 0.85 : hasLabel ? 0.65 : 0.45}
			/>
			{(hasLabel || selected) && (
				<EdgeLabelRenderer>
					<div
						style={{
							position: "absolute",
							transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
						}}
						className="nodrag nopan pointer-events-auto flex items-center gap-1"
					>
						{hasLabel && (
							<div
								style={{
									backgroundColor: "var(--vf-surface)",
									backgroundImage: semanticTone
										? `linear-gradient(${semanticTone.bg}, ${semanticTone.bg})`
										: undefined,
									border: `1.5px solid ${semanticTone ? semanticTone.border : "var(--vf-border-strong)"}`,
									color: semanticTone ? semanticTone.fg : "var(--vf-text)",
									boxShadow: "var(--vf-shadow-sm)",
								}}
								className="vf-mono flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold"
							>
								<span
									aria-hidden="true"
									className="h-1.5 w-1.5 rounded-full"
									style={{ background: strokeColor }}
								/>
								<span>{label}</span>
								<span aria-hidden="true" className="opacity-70">
									›
								</span>
							</div>
						)}
						{selected && (
							<button
								type="button"
								aria-label="Remove connection"
								onClick={(e) => {
									e.stopPropagation();
									void deleteElements({ edges: [{ id }] });
								}}
								className="flex h-5 w-5 cursor-pointer items-center justify-center rounded-full transition-transform hover:scale-110"
								style={{
									background: "var(--vf-failed)",
									color: "var(--vf-failed-on)",
									boxShadow: "var(--vf-shadow-sm)",
								}}
							>
								<X size={11} aria-hidden="true" />
							</button>
						)}
					</div>
				</EdgeLabelRenderer>
			)}
		</>
	);
}

function CanvasToolbar({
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
					onClick={() => void fitView({ padding: 0.2, duration: 220 })}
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
					onClick={() => void fitView({ padding: 0.2, duration: 220 })}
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

export const WORKFLOW_NODE_TYPES = { vflow: VFlowNodeCard };
export const WORKFLOW_EDGE_TYPES = { vflow: VFlowEdge };
export const WORKFLOW_DEFAULT_EDGE_OPTIONS = { type: "vflow" as const };

export interface WorkflowCanvasProps {
	locale: Locale;
	theme: "dark" | "light";
	nodes: Node<RFNodeData>[];
	edges: RFEdge[];
	onNodesChange: OnNodesChange<Node<RFNodeData>>;
	onEdgesChange: OnEdgesChange<RFEdge>;
	onNodeDragStop?: OnNodeDrag<Node<RFNodeData>>;
	onNodesDelete?: OnNodesDelete<Node<RFNodeData>>;
	onEdgesDelete?: OnEdgesDelete<RFEdge>;
	onConnect: (connection: Connection) => void;
	onNodeClick: (nodeId: string) => void;
	onEdgeClick: (edgeId: string) => void;
	onPaneClick?: () => void;
	onDrop?: (e: DragEvent<HTMLDivElement>) => void;
	onAutoLayout?: () => void;
	className?: string;
	ariaLabel?: string;
}

/**
 * Shared React Flow canvas organism with thick directional edges,
 * floating cockpit toolbar, toggleable color-coded MiniMap, and flow legend.
 */
export function WorkflowCanvas({
	locale,
	theme,
	nodes,
	edges,
	onNodesChange,
	onEdgesChange,
	onNodeDragStop,
	onNodesDelete,
	onEdgesDelete,
	onConnect,
	onNodeClick,
	onEdgeClick,
	onPaneClick,
	onDrop,
	onAutoLayout,
	className = "h-[520px] min-h-[420px] md:h-[calc(100vh-225px)]",
	ariaLabel = "Workflow canvas",
}: WorkflowCanvasProps) {
	const [showMiniMap, setShowMiniMap] = useState(true);

	return (
		<div
			role="application"
			aria-label={ariaLabel}
			className={`relative overflow-hidden rounded-lg ${className}`}
			style={{
				border: "1px solid var(--vf-border)",
				background: "var(--vf-surface-sunken)",
				boxShadow: "var(--vf-shadow-sm)",
			}}
			onDragOver={
				onDrop
					? (e) => {
							e.preventDefault();
							e.dataTransfer.dropEffect = "move";
						}
					: undefined
			}
			onDrop={onDrop}
		>
			<ReactFlow
				className={theme}
				nodes={nodes}
				edges={edges}
				nodeTypes={WORKFLOW_NODE_TYPES}
				edgeTypes={WORKFLOW_EDGE_TYPES}
				defaultEdgeOptions={WORKFLOW_DEFAULT_EDGE_OPTIONS}
				connectionLineType={ConnectionLineType.SmoothStep}
				connectionLineStyle={{
					stroke: "var(--vf-accent)",
					strokeWidth: 3.5,
					strokeDasharray: "6 4",
				}}
				snapToGrid
				snapGrid={[12, 12]}
				onNodesChange={onNodesChange}
				onEdgesChange={onEdgesChange}
				onNodeDragStop={onNodeDragStop}
				onNodesDelete={onNodesDelete}
				onEdgesDelete={onEdgesDelete}
				onConnect={onConnect}
				onNodeClick={(_, n) => onNodeClick(n.id)}
				onEdgeClick={(_, edge) => onEdgeClick(edge.id)}
				onPaneClick={onPaneClick}
				fitView
				fitViewOptions={{ padding: 0.2 }}
			>
				{showMiniMap && (
					<MiniMap
						pannable
						zoomable
						style={{ width: 136, height: 84 }}
						nodeBorderRadius={6}
						nodeColor={(node) => {
							const nodeType = (node.data as RFNodeData | undefined)?.nodeType ?? "agent";
							return TONE_VARS[getWorkflowNodeTone(nodeType)].solid;
						}}
						maskColor="var(--vf-scrim)"
					/>
				)}
				<Background
					variant={BackgroundVariant.Dots}
					color="var(--vf-border-strong)"
					gap={20}
					size={1.5}
				/>

				<FlowPanel position="top-left" className="m-2.5">
					<div
						className="vf-mono pointer-events-none flex items-center gap-2 rounded-full px-3 py-1 text-[11px] font-medium"
						style={{
							background: "var(--vf-surface)",
							border: "1px solid var(--vf-border)",
							color: "var(--vf-text-secondary)",
							boxShadow: "var(--vf-shadow-xs)",
						}}
					>
						<span>
							{nodes.length} {t(locale, "wf_nodes_count")}
						</span>
						<span aria-hidden="true" style={{ color: "var(--vf-text-subtle)" }}>
							·
						</span>
						<span>
							{edges.length} {t(locale, "wf_edges_count")}
						</span>
						<span aria-hidden="true" style={{ color: "var(--vf-border-strong)" }}>
							|
						</span>
						<span className="hidden items-center gap-1 sm:inline-flex">
							<span
								aria-hidden="true"
								className="inline-block h-2 w-2 rounded-full"
								style={{ background: "var(--vf-accent)" }}
							/>
							<span aria-hidden="true" style={{ color: "var(--vf-text-muted)" }}>
								→
							</span>
							<span
								aria-hidden="true"
								className="inline-block h-2 w-2 rounded-[2px]"
								style={{ border: "1.5px solid var(--vf-accent)" }}
							/>
							<span style={{ color: "var(--vf-text-muted)" }}>{t(locale, "wf_flow_legend")}</span>
						</span>
					</div>
				</FlowPanel>

				<CanvasToolbar
					locale={locale}
					showMiniMap={showMiniMap}
					onToggleMiniMap={() => setShowMiniMap((v) => !v)}
					onAutoLayout={onAutoLayout}
				/>

				<FlowPanel position="bottom-left" className="m-2.5 hidden sm:block">
					<div
						className="pointer-events-none rounded-full px-2.5 py-1 text-[11px]"
						style={{
							background: "var(--vf-surface)",
							border: "1px solid var(--vf-border)",
							color: "var(--vf-text-muted)",
							boxShadow: "var(--vf-shadow-xs)",
						}}
					>
						{t(locale, "wf_canvas_hint")}
					</div>
				</FlowPanel>
			</ReactFlow>
		</div>
	);
}
