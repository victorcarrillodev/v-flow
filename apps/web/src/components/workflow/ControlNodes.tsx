import { cn, IconWell, type SemanticTone, type TONE_VARS, WorkflowNodeIcon } from "@vflow/ui";
import type { NodeType } from "@vflow/workflow-schema";
import type { WorkflowNodeShape } from "../WorkflowNodeGlyphs.js";

export interface NodeShapeRenderContext {
	nodeType: NodeType;
	shape: WorkflowNodeShape;
	shortTag: string;
	label: string;
	config: Record<string, string>;
	configEntries: Array<[string, string]>;
	tone: SemanticTone;
	v: (typeof TONE_VARS)[keyof typeof TONE_VARS];
	strokeColor: string;
	accentBorder: string;
	selected: boolean;
	className?: string;
}

export function renderControlNodeShape(ctx: NodeShapeRenderContext) {
	const { nodeType, shape, shortTag, label, config, tone, v, strokeColor, selected, className } =
		ctx;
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

		default:
			return null;
	}
}
