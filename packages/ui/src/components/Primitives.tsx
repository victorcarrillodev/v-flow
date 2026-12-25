import { AlertCircle, Inbox, Loader2 } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "../lib/cn.js";
import { getStatusMeta, IconWell, type SemanticTone, StatusIcon, TONE_VARS } from "./Icons.js";

export function StatusBadge({ status, label }: { status: string; label?: string }) {
	const meta = getStatusMeta(status);
	const v = TONE_VARS[meta.tone];
	return (
		<span
			className="vf-badge vf-mono"
			style={{
				color: v.fg,
				background: v.bg,
				border: `1px solid ${v.border}`,
			}}
		>
			{meta.pulse ? (
				<span
					className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full"
					style={{ background: v.solid }}
					aria-hidden="true"
				/>
			) : (
				<StatusIcon status={status} size={11} />
			)}
			<span>{label ?? status}</span>
		</span>
	);
}

export function Panel({
	title,
	description,
	icon,
	tone = "neutral",
	count,
	actions,
	children,
	className,
	noPadding = false,
}: {
	title?: string;
	description?: string;
	icon?: ReactNode;
	tone?: SemanticTone;
	count?: number;
	actions?: ReactNode;
	children: ReactNode;
	className?: string;
	noPadding?: boolean;
}) {
	return (
		<section className={cn("vf-panel overflow-hidden", className)}>
			{(title || actions) && (
				<header className="vf-panel-header flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
					<div className="flex min-w-0 items-center gap-2.5">
						{icon && (
							<IconWell tone={tone} size="sm">
								{icon}
							</IconWell>
						)}
						<div className="min-w-0">
							<div className="flex items-center gap-2">
								{title && <h2 className="truncate text-[13.5px] font-semibold">{title}</h2>}
								{count !== undefined && (
									<span
										className="vf-mono vf-tabular rounded-full px-1.5 py-0.5 text-[10px] font-semibold"
										style={{
											background: "var(--vf-surface-elevated)",
											border: "1px solid var(--vf-border)",
											color: "var(--vf-text-muted)",
										}}
									>
										{count}
									</span>
								)}
							</div>
							{description && (
								<p className="truncate text-[11px]" style={{ color: "var(--vf-text-muted)" }}>
									{description}
								</p>
							)}
						</div>
					</div>
					{actions && <div className="flex flex-wrap items-center gap-1.5">{actions}</div>}
				</header>
			)}
			<div className={noPadding ? "" : "p-4"}>{children}</div>
		</section>
	);
}

const BUTTON_VARIANTS: Record<string, string> = {
	default: "vf-btn-default",
	primary: "vf-btn-primary",
	amber: "vf-btn-amber",
	success: "vf-btn-success",
	danger: "vf-btn-danger",
	ghost: "vf-btn-ghost",
};

const BUTTON_SIZES: Record<string, string> = {
	sm: "px-2.5 py-1 text-[11.5px]",
	md: "px-3 py-1.5 text-xs",
};

export function ActionButton({
	children,
	icon,
	onClick,
	variant = "default",
	size = "md",
	disabled = false,
	loading = false,
	type = "button",
	className,
	title,
	ariaLabel,
}: {
	children: ReactNode;
	icon?: ReactNode;
	onClick?: () => void;
	variant?: "default" | "primary" | "amber" | "success" | "danger" | "ghost";
	size?: "sm" | "md";
	disabled?: boolean;
	loading?: boolean;
	type?: "button" | "submit";
	className?: string;
	title?: string;
	ariaLabel?: string;
}) {
	const isDisabled = disabled || loading;
	return (
		<button
			type={type}
			disabled={isDisabled}
			aria-busy={loading || undefined}
			aria-label={ariaLabel}
			title={title}
			onClick={onClick}
			className={cn("vf-btn", BUTTON_VARIANTS[variant], BUTTON_SIZES[size], className)}
		>
			{loading ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : icon}
			{children}
		</button>
	);
}

export function Skeleton({ className = "h-4 w-full" }: { className?: string }) {
	return (
		<div
			aria-hidden="true"
			className={cn("animate-pulse rounded-md", className)}
			style={{
				background: "var(--vf-surface-elevated)",
				border: "1px solid var(--vf-border-subtle)",
			}}
		/>
	);
}

export function EmptyState({
	icon,
	title,
	description,
	action,
}: {
	icon?: ReactNode;
	title: string;
	description?: string;
	action?: ReactNode;
}) {
	return (
		<div
			className="flex flex-col items-center justify-center gap-2 rounded-md border border-dashed px-4 py-7 text-center"
			style={{
				borderColor: "var(--vf-border)",
				background: "var(--vf-surface-sunken)",
			}}
		>
			<IconWell tone="neutral" size="lg">
				{icon ?? <Inbox size={18} />}
			</IconWell>
			<div className="text-xs font-semibold">{title}</div>
			{description && (
				<p className="max-w-md text-xs leading-relaxed" style={{ color: "var(--vf-text-muted)" }}>
					{description}
				</p>
			)}
			{action && <div className="mt-1">{action}</div>}
		</div>
	);
}

export function ErrorAlert({
	message,
	onRetry,
	retryLabel,
}: {
	message: string;
	onRetry?: () => void;
	retryLabel?: string;
}) {
	return (
		<div
			role="alert"
			className="flex flex-wrap items-center justify-between gap-2.5 rounded-md px-3.5 py-2.5 text-xs"
			style={{
				background: "var(--vf-failed-bg)",
				border: "1px solid var(--vf-failed-border)",
				color: "var(--vf-text)",
			}}
		>
			<div className="flex min-w-0 items-center gap-2.5">
				<IconWell tone="failed" size="sm">
					<AlertCircle size={14} />
				</IconWell>
				<span className="min-w-0 break-words">{message}</span>
			</div>
			{onRetry && (
				<ActionButton variant="danger" size="sm" onClick={onRetry}>
					{retryLabel ?? "Retry"}
				</ActionButton>
			)}
		</div>
	);
}
