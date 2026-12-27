import { getWorkflowNodeTone, StatusBadge, TONE_VARS } from "@vflow/ui";
import type { NodeType, RFNodeData } from "@vflow/workflow-schema";
import { Handle, type Node, type NodeProps, Position } from "@xyflow/react";
import type { CSSProperties } from "react";
import {
	WORKFLOW_NODE_ARCHETYPE,
	type WorkflowNodeShape,
	WorkflowNodeShapeGlyph,
} from "./WorkflowNodeGlyphs.js";
import { renderControlNodeShape } from "./workflow/ControlNodes.js";
import { renderExecutionGovernanceNodeShape } from "./workflow/ExecutionGovernanceNodes.js";

export { WORKFLOW_NODE_ARCHETYPE, type WorkflowNodeShape, WorkflowNodeShapeGlyph };

export interface WorkflowNodeVisualProps {
	nodeType: NodeType;
	label: string;
	config?: Record<string, string>;
	runStatus?: string;
	selected?: boolean;
	className?: string;
}

/**
 * Pure visual renderer for all 10 geometric workflow node silhouettes,
 * shared between `VFlowNodeCard` (canvas) and Design Studio.
 */
export function WorkflowNodeVisual({
	nodeType,
	label,
	config = {},
	runStatus,
	selected = false,
	className,
}: WorkflowNodeVisualProps) {
	const tone = getWorkflowNodeTone(nodeType);
	const v = TONE_VARS[tone];
	const { shape, shortTag } = WORKFLOW_NODE_ARCHETYPE[nodeType];
	const ctx = {
		nodeType,
		shape,
		shortTag,
		label,
		config,
		configEntries: Object.entries(config),
		tone,
		v,
		strokeColor: selected ? "var(--vf-accent)" : v.solid,
		accentBorder: selected ? "var(--vf-accent)" : v.border,
		selected,
		className,
	};

	const body = renderControlNodeShape(ctx) ?? renderExecutionGovernanceNodeShape(ctx);

	return (
		<div
			data-node-type={nodeType}
			data-node-shape={shape}
			className="relative"
			style={
				{
					"--vf-node-accent": v.solid,
					"--vf-node-glow": v.glow,
				} as CSSProperties
			}
		>
			{body}
			{runStatus && (
				<div className="mt-1.5 flex justify-end">
					<StatusBadge status={runStatus} />
				</div>
			)}
		</div>
	);
}

/**
 * React Flow node wrapper with topology-aware source/target handles:
 * - `trigger`: output-only
 * - `end`: input-only
 * - all other 8 nodes: input (left) + output (right)
 */
export function VFlowNodeCard({ data, selected }: NodeProps<Node<RFNodeData>>) {
	const tone = getWorkflowNodeTone(data.nodeType);
	const v = TONE_VARS[tone];
	const showTarget = data.nodeType !== "trigger";
	const showSource = data.nodeType !== "end";

	return (
		<div
			className="relative"
			style={
				{
					"--vf-node-accent": v.solid,
					"--vf-node-glow": v.glow,
				} as CSSProperties
			}
		>
			{showTarget && <Handle type="target" position={Position.Left} />}
			<WorkflowNodeVisual
				nodeType={data.nodeType}
				label={data.label}
				config={data.config}
				runStatus={data.runStatus}
				selected={selected}
			/>
			{showSource && <Handle type="source" position={Position.Right} />}
		</div>
	);
}
