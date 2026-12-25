import { ArrowUpRight } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "../lib/cn.js";
import { IconWell, type SemanticTone, TONE_VARS } from "./Icons.js";
import { Skeleton } from "./Primitives.js";

export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
	return <kbd className={cn("vf-kbd", className)}>{children}</kbd>;
}

export function PageHeader({
	icon,
	tone = "accent",
	title,
	subtitle,
	badge,
	actions,
}: {
	icon?: ReactNode;
	tone?: SemanticTone;
	title: string;
	subtitle?: string;
	badge?: ReactNode;
	actions?: ReactNode;
}) {
	return (
		<div className="flex flex-wrap items-center justify-between gap-3 pb-1">
			<div className="flex min-w-0 items-center gap-3">
				{icon && (
					<IconWell tone={tone} size="lg">
						{icon}
					</IconWell>
				)}
				<div className="min-w-0">
					<div className="flex flex-wrap items-center gap-2">
						<h1 className="truncate text-[18px] font-semibold tracking-tight">{title}</h1>
						{badge}
					</div>
					{subtitle && (
						<p className="mt-0.5 truncate text-xs" style={{ color: "var(--vf-text-muted)" }}>
							{subtitle}
						</p>
					)}
				</div>
			</div>
			{actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
		</div>
	);
}

export function StatCard({
	label,
	value,
	hint,
	icon,
	tone = "accent",
	loading = false,
	highlight = false,
	onClick,
}: {
	label: string;
	value: number | string;
	hint?: string;
	icon?: ReactNode;
	tone?: SemanticTone;
	loading?: boolean;
	highlight?: boolean;
	onClick?: () => void;
}) {
	const toneVars = TONE_VARS[tone];
	return (
		<button
			type="button"
			onClick={onClick}
			className="vf-stat-card cursor-pointer p-3.5 text-left"
			style={{
				borderColor: highlight ? toneVars.border : undefined,
				boxShadow: highlight ? `0 0 0 1px ${toneVars.border}, var(--vf-shadow-sm)` : undefined,
			}}
		>
			{highlight && (
				<span
					aria-hidden="true"
					className="absolute inset-x-0 top-0 h-[2px]"
					style={{ background: toneVars.solid }}
				/>
			)}
			<div className="flex items-start justify-between gap-2">
				<span className="text-xs font-medium" style={{ color: "var(--vf-text-muted)" }}>
					{label}
				</span>
				{icon && (
					<IconWell tone={tone} size="sm">
						{icon}
					</IconWell>
				)}
			</div>
			{loading ? (
				<Skeleton className="mt-2.5 h-7 w-14" />
			) : (
				<div className="vf-tabular mt-2 text-[26px] leading-none font-bold tracking-tight">
					{value}
				</div>
			)}
			{hint && (
				<div
					className="mt-2 flex items-center justify-between gap-1 text-[11px]"
					style={{ color: highlight ? toneVars.fg : "var(--vf-text-muted)" }}
				>
					<span className="truncate">{hint}</span>
					<ArrowUpRight size={12} aria-hidden="true" className="shrink-0 opacity-70" />
				</div>
			)}
		</button>
	);
}
