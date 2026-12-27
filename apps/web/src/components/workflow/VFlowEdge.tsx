import { TONE_VARS } from "@vflow/ui";
import {
	BaseEdge,
	EdgeLabelRenderer,
	type EdgeProps,
	getSmoothStepPath,
	useReactFlow,
} from "@xyflow/react";
import { X } from "lucide-react";
import { useId } from "react";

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
	data,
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
								aria-label={
									typeof (data as { removeLabel?: unknown } | undefined)?.removeLabel === "string"
										? String((data as { removeLabel?: unknown }).removeLabel)
										: "Remove connection"
								}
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
