import {
	cn,
	getWorkflowNodeTone,
	IconWell,
	StatusBadge,
	TONE_VARS,
	WorkflowNodeIcon,
} from "@vflow/ui";
import type { NodeType, RFNodeData } from "@vflow/workflow-schema";
import { Handle, type Node, type NodeProps, Position } from "@xyflow/react";
import type { CSSProperties } from "react";
import {
	WORKFLOW_NODE_ARCHETYPE,
	type WorkflowNodeShape,
	WorkflowNodeShapeGlyph,
} from "./WorkflowNodeGlyphs.js";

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
	const configEntries = Object.entries(config);
	const strokeColor = selected ? "var(--vf-accent)" : v.solid;
	const accentBorder = selected ? "var(--vf-accent)" : v.border;

	const renderBody = () => {
		switch (shape) {
			case "launch-capsule":
				return (
					<div
						className={cn(
							"relative flex min-w-[200px] items-center gap-2.5 rounded-l-full rounded-r-xl py-2 pr-4 pl-2",
							className,
						)}
						style={{
							background: "var(--vf-surface-elevated)",
							border: `2px solid ${strokeColor}`,
							boxShadow: selected
								? "0 0 0 3px var(--vf-accent-glow), var(--vf-shadow-md)"
								: `0 0 0 3px ${v.bg}, var(--vf-shadow-sm)`,
							color: "var(--vf-text)",
						}}
					>
						<span
							aria-hidden="true"
							className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full"
							style={{
								background: v.bg,
								color: v.fg,
								border: `1.5px solid ${v.border}`,
							}}
						>
							<WorkflowNodeIcon type={nodeType} size={15} />
							<span
								className="absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full"
								style={{
									background: v.solid,
									boxShadow: "0 0 0 2px var(--vf-surface-elevated)",
								}}
							/>
						</span>
						<div className="min-w-0 flex-1">
							<div
								className="vf-mono text-[10px] font-bold tracking-wider uppercase"
								style={{ color: v.fg }}
							>
								{shortTag}
							</div>
							<div className="truncate text-sm font-semibold">{label}</div>
							{config.event && (
								<div
									className="vf-mono truncate text-[11px]"
									style={{ color: "var(--vf-text-muted)" }}
								>
									on: {config.event}
								</div>
							)}
						</div>
					</div>
				);

			case "stop-octagon":
				return (
					<div
						className={cn(
							"relative flex min-w-[196px] items-center justify-between gap-2.5 py-2.5",
							className,
						)}
						style={{
							color: "var(--vf-text)",
							paddingInline: "max(20px, 9.5%)",
							filter: selected
								? "drop-shadow(0 0 8px var(--vf-accent-glow))"
								: "drop-shadow(0 3px 6px rgba(0, 0, 0, 0.28))",
						}}
					>
						<svg
							aria-hidden="true"
							viewBox="0 0 196 76"
							preserveAspectRatio="none"
							className="pointer-events-none absolute inset-0 h-full w-full"
						>
							<polygon
								points="15,2 181,2 194,15 194,61 181,74 15,74 2,61 2,15"
								fill="var(--vf-surface-elevated)"
								stroke={strokeColor}
								strokeWidth={selected ? 2.5 : 2}
								vectorEffect="non-scaling-stroke"
							/>
						</svg>
						<div className="relative z-10 min-w-0 flex-1 pl-1">
							<div
								className="vf-mono text-[10px] font-bold tracking-wider uppercase"
								style={{ color: v.fg }}
							>
								{shortTag}
							</div>
							<div className="truncate text-sm font-semibold">{label}</div>
						</div>
						<span
							aria-hidden="true"
							className="relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
							style={{
								background: v.solid,
								color: v.on,
								boxShadow: `0 0 0 2px ${v.bg}`,
							}}
						>
							<WorkflowNodeIcon type={nodeType} size={14} />
						</span>
					</div>
				);

			case "diamond-decision":
				return (
					<div
						className={cn("relative min-w-[244px] py-2.5", className)}
						style={{
							color: "var(--vf-text)",
							paddingInline: "max(30px, 11.5%)",
							filter: selected
								? "drop-shadow(0 0 8px var(--vf-accent-glow))"
								: "drop-shadow(0 3px 6px rgba(0, 0, 0, 0.28))",
						}}
					>
						<svg
							aria-hidden="true"
							viewBox="0 0 244 96"
							preserveAspectRatio="none"
							className="pointer-events-none absolute inset-0 h-full w-full"
						>
							<polygon
								points="20,2 224,2 242,48 224,94 20,94 2,48"
								fill="var(--vf-surface-elevated)"
								stroke={strokeColor}
								strokeWidth={selected ? 2.5 : 2}
								vectorEffect="non-scaling-stroke"
							/>
						</svg>
						<div className="relative z-10 flex items-center gap-2.5">
							<span
								aria-hidden="true"
								className="flex h-7 w-7 shrink-0 rotate-45 items-center justify-center rounded-[5px]"
								style={{
									background: v.bg,
									color: v.fg,
									border: `1.5px solid ${v.border}`,
								}}
							>
								<span className="-rotate-45">
									<WorkflowNodeIcon type={nodeType} size={13} />
								</span>
							</span>
							<div className="min-w-0 flex-1">
								<div className="flex items-center justify-between gap-1.5">
									<span
										className="vf-mono text-[10px] font-bold tracking-wider uppercase"
										style={{ color: v.fg }}
									>
										{shortTag}
									</span>
									<span className="vf-mono flex items-center gap-1 text-[10px] font-semibold">
										<span
											className="rounded px-1"
											style={{
												background: "var(--vf-succeeded-bg)",
												color: "var(--vf-succeeded-fg)",
											}}
										>
											T
										</span>
										<span
											className="rounded px-1"
											style={{ background: "var(--vf-failed-bg)", color: "var(--vf-failed-fg)" }}
										>
											F
										</span>
									</span>
								</div>
								<div className="truncate text-sm font-semibold">{label}</div>
							</div>
						</div>
						{config.expr && (
							<div
								className="vf-mono relative z-10 mt-1.5 truncate rounded px-2 py-0.5 text-[11px]"
								style={{
									background: "var(--vf-surface-sunken)",
									border: "1px solid var(--vf-border-subtle)",
									color: "var(--vf-text-secondary)",
								}}
							>
								? {config.expr}
							</div>
						)}
					</div>
				);

			case "waisted-bus":
				return (
					<div
						className={cn("relative min-w-[228px] px-4 py-3.5", className)}
						style={{
							color: "var(--vf-text)",
							filter: selected
								? "drop-shadow(0 0 8px var(--vf-accent-glow))"
								: "drop-shadow(0 3px 6px rgba(0, 0, 0, 0.28))",
						}}
					>
						<svg
							aria-hidden="true"
							viewBox="0 0 228 94"
							preserveAspectRatio="none"
							className="pointer-events-none absolute inset-0 h-full w-full"
						>
							<path
								d="M 12,2 L 90,2 L 100,11 L 128,11 L 138,2 L 216,2 L 226,12 L 226,82 L 216,92 L 138,92 L 128,83 L 100,83 L 90,92 L 12,92 L 2,82 L 2,12 Z"
								fill="var(--vf-surface-elevated)"
								stroke={strokeColor}
								strokeWidth={selected ? 2.5 : 2}
								vectorEffect="non-scaling-stroke"
							/>
						</svg>
						<div className="relative z-10 flex items-center gap-2.5">
							<IconWell tone={tone} size="sm">
								<WorkflowNodeIcon type={nodeType} size={14} />
							</IconWell>
							<div className="min-w-0 flex-1">
								<div
									className="vf-mono text-[10px] font-bold tracking-wider uppercase"
									style={{ color: v.fg }}
								>
									{shortTag}
								</div>
								<div className="truncate text-sm font-semibold">{label}</div>
							</div>
						</div>
						<div
							aria-hidden="true"
							className="relative z-10 mt-2 border-t border-dashed pt-1.5"
							style={{ borderColor: v.border }}
						>
							<div
								className="vf-mono flex items-center justify-between text-[10px]"
								style={{ color: "var(--vf-text-muted)" }}
							>
								<span>fan-out ∥</span>
								<span>sync</span>
							</div>
						</div>
					</div>
				);

			case "compute-cartridge":
				return (
					<div
						className={cn("relative min-w-[236px]", className)}
						style={{ color: "var(--vf-text)" }}
					>
						{/* Protruding top-left module tab */}
						<div
							className="inline-flex items-center gap-1.5 rounded-t-lg px-2.5 py-1"
							style={{
								background: v.bg,
								borderTop: `2px solid ${strokeColor}`,
								borderLeft: `2px solid ${strokeColor}`,
								borderRight: `2px solid ${strokeColor}`,
								color: v.fg,
							}}
						>
							<WorkflowNodeIcon type={nodeType} size={12} />
							<span className="vf-mono text-[10px] font-bold tracking-wider uppercase">
								{shortTag}
							</span>
						</div>
						<div
							className="relative -mt-px overflow-hidden rounded-tr-xl rounded-b-xl px-3 py-2.5"
							style={{
								background: "var(--vf-surface-elevated)",
								border: `1.5px solid ${accentBorder}`,
								borderTop: `2.5px solid ${strokeColor}`,
								boxShadow: selected
									? "0 0 0 3px var(--vf-accent-glow), var(--vf-shadow-md)"
									: "var(--vf-shadow-sm)",
							}}
						>
							<div className="flex items-center justify-between gap-2">
								<div className="truncate text-sm font-semibold">{label}</div>
								{config.agent_id && (
									<span
										className="vf-mono shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold"
										style={{
											background: v.bg,
											border: `1px solid ${v.border}`,
											color: v.fg,
										}}
									>
										@{config.agent_id}
									</span>
								)}
							</div>
							{config.prompt && (
								<div
									className="vf-mono mt-1.5 line-clamp-2 rounded px-2 py-1 text-[11px] leading-snug"
									style={{
										background: "var(--vf-surface-sunken)",
										border: "1px solid var(--vf-border-subtle)",
										color: "var(--vf-text-muted)",
									}}
								>
									{config.prompt}
								</div>
							)}
						</div>
					</div>
				);

			case "folded-ticket":
				return (
					<div
						className={cn("relative min-w-[224px] py-2.5 pr-7 pl-4", className)}
						style={{
							color: "var(--vf-text)",
							filter: selected
								? "drop-shadow(0 0 8px var(--vf-accent-glow))"
								: "drop-shadow(0 3px 6px rgba(0, 0, 0, 0.25))",
						}}
					>
						<svg
							aria-hidden="true"
							viewBox="0 0 224 88"
							preserveAspectRatio="none"
							className="pointer-events-none absolute inset-0 h-full w-full"
						>
							<polygon
								points="8,2 200,2 222,24 222,86 8,86 2,80 2,8"
								fill="var(--vf-surface-elevated)"
								stroke={accentBorder}
								strokeWidth="1.5"
								vectorEffect="non-scaling-stroke"
							/>
							<polygon
								points="200,2 200,24 222,24"
								fill={v.bg}
								stroke={strokeColor}
								strokeWidth="1.5"
								vectorEffect="non-scaling-stroke"
							/>
							<line
								x1="4.5"
								y1="5"
								x2="4.5"
								y2="83"
								stroke={strokeColor}
								strokeWidth="5"
								strokeLinecap="round"
							/>
						</svg>
						<div className="relative z-10 flex items-center gap-2.5 pl-1">
							<IconWell tone={tone} size="sm">
								<WorkflowNodeIcon type={nodeType} size={13} />
							</IconWell>
							<div className="min-w-0 flex-1">
								<div
									className="vf-mono text-[10px] font-bold tracking-wider uppercase"
									style={{ color: v.fg }}
								>
									{shortTag}
								</div>
								<div className="truncate text-sm font-semibold">{label}</div>
							</div>
						</div>
						{configEntries.length > 0 && (
							<div className="relative z-10 mt-2 flex flex-wrap gap-1 pl-1">
								{configEntries.slice(0, 2).map(([k, val]) => (
									<span
										key={k}
										className="vf-mono max-w-44 truncate rounded px-1.5 py-0.5 text-[11px]"
										style={{
											background: "var(--vf-surface-sunken)",
											border: "1px solid var(--vf-border-subtle)",
											color: "var(--vf-text-muted)",
										}}
									>
										{k}: {val}
									</span>
								))}
							</div>
						)}
					</div>
				);

			case "layered-stack": {
				const rawCaps = config.capabilities ?? config.scope ?? "";
				const capItems = rawCaps
					.split(",")
					.map((s) => s.trim())
					.filter(Boolean);
				return (
					<div className={cn("relative min-w-[228px] pr-2.5 pb-2.5", className)}>
						<div
							aria-hidden="true"
							className="absolute inset-0 translate-x-2 translate-y-2 rounded-lg"
							style={{
								background: "var(--vf-surface-sunken)",
								border: `1.5px solid ${v.border}`,
							}}
						/>
						<div
							aria-hidden="true"
							className="absolute inset-0 translate-x-1 translate-y-1 rounded-lg"
							style={{
								background: "var(--vf-surface)",
								border: `1.5px solid ${v.border}`,
							}}
						/>
						<div
							className="relative rounded-lg px-3 py-2.5"
							style={{
								background: "var(--vf-surface-elevated)",
								border: `1.5px solid ${strokeColor}`,
								boxShadow: selected
									? "0 0 0 3px var(--vf-accent-glow), var(--vf-shadow-md)"
									: "var(--vf-shadow-sm)",
								color: "var(--vf-text)",
							}}
						>
							<div className="flex items-center gap-2.5">
								<IconWell tone={tone} size="sm">
									<WorkflowNodeIcon type={nodeType} size={13} />
								</IconWell>
								<div className="min-w-0 flex-1">
									<div
										className="vf-mono text-[10px] font-bold tracking-wider uppercase"
										style={{ color: v.fg }}
									>
										{shortTag}
									</div>
									<div className="truncate text-sm font-semibold">{label}</div>
								</div>
							</div>
							{capItems.length > 0 && (
								<div className="mt-2 flex flex-wrap gap-1">
									{capItems.slice(0, 3).map((cap) => (
										<span
											key={cap}
											className="vf-mono rounded-full px-2 py-0.5 text-[11px] font-medium"
											style={{
												background: v.bg,
												border: `1px solid ${v.border}`,
												color: v.fg,
											}}
										>
											{cap}
										</span>
									))}
								</div>
							)}
						</div>
					</div>
				);
			}

			case "security-gate":
				return (
					<div
						className={cn("relative min-w-[232px] overflow-hidden", className)}
						style={{
							color: "var(--vf-text)",
							clipPath: "polygon(7% 0%, 93% 0%, 100% 16%, 100% 100%, 0% 100%, 0% 16%)",
							filter: selected
								? "drop-shadow(0 0 8px var(--vf-accent-glow))"
								: "drop-shadow(0 3px 6px rgba(0, 0, 0, 0.25))",
						}}
					>
						<svg
							aria-hidden="true"
							viewBox="0 0 232 98"
							preserveAspectRatio="none"
							className="pointer-events-none absolute inset-0 h-full w-full"
						>
							<polygon
								points="16,2 216,2 230,16 230,96 2,96 2,16"
								fill="var(--vf-surface-elevated)"
								stroke={strokeColor}
								strokeWidth="2.2"
								strokeDasharray="7 4"
								vectorEffect="non-scaling-stroke"
							/>
						</svg>
						<div
							className="relative z-10 mx-1 mt-1 flex items-center gap-2 px-4 py-1.5"
							style={{
								background:
									"repeating-linear-gradient(-45deg, var(--vf-approval-bg) 0 6px, transparent 6px 12px)",
								borderBottom: `1px solid ${v.border}`,
							}}
						>
							<WorkflowNodeIcon type={nodeType} size={13} />
							<span
								className="vf-mono text-[10px] font-bold tracking-wider uppercase"
								style={{ color: v.fg }}
							>
								{shortTag}
							</span>
						</div>
						<div className="relative z-10 px-4 py-2">
							<div className="truncate text-sm font-semibold">{label}</div>
							{(config.reason ?? config.risk) && (
								<div className="vf-mono mt-1 truncate text-[11px]" style={{ color: v.fg }}>
									{config.reason ?? `risk: ${config.risk}`}
								</div>
							)}
						</div>
					</div>
				);

			case "audit-seal": {
				const levels = (config.levels ?? "")
					.split(",")
					.map((s) => s.trim())
					.filter(Boolean);
				return (
					<div
						className={cn("relative min-w-[232px] px-4 pt-2.5 pb-4", className)}
						style={{
							color: "var(--vf-text)",
							filter: selected
								? "drop-shadow(0 0 8px var(--vf-accent-glow))"
								: "drop-shadow(0 3px 6px rgba(0, 0, 0, 0.25))",
						}}
					>
						<svg
							aria-hidden="true"
							viewBox="0 0 232 96"
							preserveAspectRatio="none"
							className="pointer-events-none absolute inset-0 h-full w-full"
						>
							<polygon
								points="2,2 230,2 230,74 210,94 22,94 2,74"
								fill="var(--vf-surface-elevated)"
								stroke={accentBorder}
								strokeWidth="1.5"
								vectorEffect="non-scaling-stroke"
							/>
							<line
								x1="20"
								y1="89"
								x2="212"
								y2="89"
								stroke={strokeColor}
								strokeWidth="5"
								strokeLinecap="round"
							/>
						</svg>
						<div className="relative z-10 flex items-center gap-2.5">
							<IconWell tone={tone} size="sm">
								<WorkflowNodeIcon type={nodeType} size={14} />
							</IconWell>
							<div className="min-w-0 flex-1">
								<div
									className="vf-mono text-[10px] font-bold tracking-wider uppercase"
									style={{ color: v.fg }}
								>
									{shortTag}
								</div>
								<div className="truncate text-sm font-semibold">{label}</div>
							</div>
						</div>
						{levels.length > 0 && (
							<div className="relative z-10 mt-2 flex flex-wrap gap-1">
								{levels.slice(0, 3).map((lvl) => (
									<span
										key={lvl}
										className="vf-mono rounded px-1.5 py-0.5 text-[11px]"
										style={{
											background: v.bg,
											border: `1px solid ${v.border}`,
											color: v.fg,
										}}
									>
										✓ {lvl}
									</span>
								))}
							</div>
						)}
					</div>
				);
			}

			case "cli-terminal":
				return (
					<div
						className={cn("relative min-w-[228px] overflow-hidden rounded-[5px]", className)}
						style={{
							background: "var(--vf-surface-elevated)",
							border: `1.5px solid ${strokeColor}`,
							boxShadow: selected
								? "0 0 0 3px var(--vf-accent-glow), var(--vf-shadow-md)"
								: "var(--vf-shadow-sm)",
							color: "var(--vf-text)",
						}}
					>
						<div
							className="flex items-center justify-between gap-2 px-2.5 py-1.5"
							style={{
								background: "var(--vf-surface-sunken)",
								borderBottom: `1px solid ${v.border}`,
							}}
						>
							<div className="flex items-center gap-1" aria-hidden="true">
								<span className="h-2 w-2 rounded-full" style={{ background: v.solid }} />
								<span className="h-2 w-2 rounded-full" style={{ background: v.border }} />
								<span className="h-2 w-2 rounded-full" style={{ background: v.border }} />
							</div>
							<span
								className="vf-mono text-[10px] font-bold tracking-wider uppercase"
								style={{ color: v.fg }}
							>
								{shortTag}
							</span>
							<WorkflowNodeIcon type={nodeType} size={12} />
						</div>
						<div className="px-3 py-2">
							<div className="truncate text-sm font-semibold">{label}</div>
							<div
								className="vf-mono mt-1.5 truncate rounded-[3px] px-2 py-1 text-[11px]"
								style={{
									background: "var(--vf-surface-sunken)",
									border: "1px solid var(--vf-border-subtle)",
									color: v.fg,
								}}
							>
								$ git {config.operation ?? "capture_diff"}
							</div>
						</div>
					</div>
				);
		}
	};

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
			{renderBody()}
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
