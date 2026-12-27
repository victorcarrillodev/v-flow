import { cn, IconWell, WorkflowNodeIcon } from "@vflow/ui";
import type { NodeShapeRenderContext } from "./ControlNodes.js";

export function renderExecutionGovernanceNodeShape(ctx: NodeShapeRenderContext) {
	const {
		nodeType,
		shape,
		shortTag,
		label,
		config,
		configEntries,
		tone,
		v,
		strokeColor,
		accentBorder,
		selected,
		className,
	} = ctx;
	switch (shape) {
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
		default:
			return null;
	}
}
