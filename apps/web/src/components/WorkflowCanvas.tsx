import { getWorkflowNodeTone, type Locale, TONE_VARS, t } from "@vflow/ui";
import type { NodeType, RFEdge, RFNodeData } from "@vflow/workflow-schema";
import {
	Background,
	BackgroundVariant,
	type Connection,
	ConnectionLineType,
	Panel as FlowPanel,
	MiniMap,
	type Node,
	type OnDelete,
	type OnEdgesChange,
	type OnEdgesDelete,
	type OnNodeDrag,
	type OnNodesChange,
	type OnNodesDelete,
	ReactFlow,
	type ReactFlowInstance,
} from "@xyflow/react";
import { type DragEvent, useEffect, useMemo, useRef, useState } from "react";
import { VFlowNodeCard } from "./WorkflowNodes.js";
import { CanvasToolbar } from "./workflow/CanvasToolbar.js";
import { VFlowEdge } from "./workflow/VFlowEdge.js";

export { VFlowEdge };

export const WORKFLOW_NODE_TYPES = { vflow: VFlowNodeCard };
export const WORKFLOW_EDGE_TYPES = { vflow: VFlowEdge };

export interface WorkflowCanvasProps {
	locale: Locale;
	theme: "dark" | "light";
	nodes: Node<RFNodeData>[];
	edges: RFEdge[];
	onNodesChange: OnNodesChange<Node<RFNodeData>>;
	onEdgesChange: OnEdgesChange<RFEdge>;
	onNodeDragStop?: OnNodeDrag<Node<RFNodeData>>;
	onDelete?: OnDelete<Node<RFNodeData>, RFEdge>;
	onNodesDelete?: OnNodesDelete<Node<RFNodeData>>;
	onEdgesDelete?: OnEdgesDelete<RFEdge>;
	onConnect: (connection: Connection) => void;
	onNodeClick: (nodeId: string) => void;
	onEdgeClick: (edgeId: string) => void;
	onPaneClick?: () => void;
	onDrop?: (e: DragEvent<HTMLDivElement>) => void;
	onDropNodeType?: (nodeType: NodeType, position: { x: number; y: number }) => void;
	onAutoLayout?: () => void;
	fitViewTrigger?: number;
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
	onDelete,
	onNodesDelete,
	onEdgesDelete,
	onConnect,
	onNodeClick,
	onEdgeClick,
	onPaneClick,
	onDrop,
	onDropNodeType,
	onAutoLayout,
	fitViewTrigger = 0,
	className = "h-full min-h-0 w-full",
	ariaLabel = "Workflow canvas",
}: WorkflowCanvasProps) {
	const [showMiniMap, setShowMiniMap] = useState(false);
	const rfInstanceRef = useRef<ReactFlowInstance<Node<RFNodeData>, RFEdge> | null>(null);

	useEffect(() => {
		if (fitViewTrigger <= 0) return;
		const frame = requestAnimationFrame(() => {
			void rfInstanceRef.current?.fitView({ padding: 0.08, duration: 220, maxZoom: 1 });
		});
		return () => cancelAnimationFrame(frame);
	}, [fitViewTrigger]);
	const defaultEdgeOptions = useMemo(
		() => ({ type: "vflow" as const, data: { removeLabel: t(locale, "delete_edge") } }),
		[locale],
	);

	const handleDrop = (e: DragEvent<HTMLDivElement>) => {
		if (onDropNodeType) {
			e.preventDefault();
			const nodeType = e.dataTransfer.getData("application/vflow-node-type") as NodeType;
			if (!nodeType) return;
			const position = rfInstanceRef.current
				? rfInstanceRef.current.screenToFlowPosition({ x: e.clientX, y: e.clientY })
				: { x: 180, y: 140 };
			onDropNodeType(nodeType, position);
			return;
		}
		onDrop?.(e);
	};

	const canDrop = Boolean(onDropNodeType || onDrop);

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
				canDrop
					? (e) => {
							e.preventDefault();
							e.dataTransfer.dropEffect = "move";
						}
					: undefined
			}
			onDrop={canDrop ? handleDrop : undefined}
		>
			<ReactFlow
				className={theme}
				style={{ width: "100%", height: "100%" }}
				onInit={(instance) => {
					rfInstanceRef.current = instance;
				}}
				nodes={nodes}
				edges={edges}
				nodeTypes={WORKFLOW_NODE_TYPES}
				edgeTypes={WORKFLOW_EDGE_TYPES}
				defaultEdgeOptions={defaultEdgeOptions}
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
				onDelete={onDelete}
				onNodesDelete={onNodesDelete}
				onEdgesDelete={onEdgesDelete}
				onConnect={onConnect}
				onNodeClick={(_, n) => onNodeClick(n.id)}
				onEdgeClick={(_, edge) => onEdgeClick(edge.id)}
				onPaneClick={onPaneClick}
				fitView
				minZoom={0.25}
				maxZoom={1.75}
				fitViewOptions={{ padding: 0.08, maxZoom: 1 }}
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

				<FlowPanel position="bottom-left" className="m-2.5 hidden lg:block">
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
