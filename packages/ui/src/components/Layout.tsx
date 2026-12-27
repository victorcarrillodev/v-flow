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
						<h1 className="vf-type-page-title truncate">{title}</h1>
						{badge}
					</div>
					{subtitle && <p className="vf-type-subtitle mt-0.5 truncate">{subtitle}</p>}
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
	const highlightStyle = {
		borderColor: highlight ? toneVars.border : undefined,
		borderTopColor: highlight ? toneVars.solid : undefined,
		boxShadow: highlight
			? `inset 0 6px 0 0 ${toneVars.solid}, 0 0 0 1px ${toneVars.border}, var(--vf-shadow-sm)`
			: undefined,
	};
	const content = (
		<>
			<div className="flex items-start justify-between gap-2">
				<span className="vf-type-label">{label}</span>
				{icon && (
					<IconWell tone={tone} size="sm">
						{icon}
					</IconWell>
				)}
			</div>
			{loading ? (
				<Skeleton className="mt-2.5 h-7 w-14" />
			) : (
				<div className="vf-type-display vf-tabular mt-2">{value}</div>
			)}
			{hint && (
				<div
					className="vf-type-caption mt-2 flex items-center justify-between gap-1"
					style={{ color: highlight ? toneVars.fg : undefined }}
				>
					<span className="truncate">{hint}</span>
					{onClick && <ArrowUpRight size={12} aria-hidden="true" className="shrink-0 opacity-70" />}
				</div>
			)}
		</>
	);

	if (onClick) {
		return (
			<button
				type="button"
				onClick={onClick}
				data-highlighted={highlight ? "true" : undefined}
				className="vf-stat-card cursor-pointer px-3.5 pt-4 pb-3.5 text-left"
				style={highlightStyle}
			>
				{content}
			</button>
		);
	}

	return (
		<div
			data-highlighted={highlight ? "true" : undefined}
			className="vf-stat-card px-3.5 pt-4 pb-3.5 text-left"
			style={highlightStyle}
		>
			{content}
		</div>
	);
}
