import { AlertCircle, Loader2 } from "lucide-react";
import type { ReactNode } from "react";

const STATUS_COLORS: Record<string, string> = {
	running: "var(--vf-running)",
	verifying: "var(--vf-verifying)",
	needs_approval: "var(--vf-approval)",
	pending: "var(--vf-approval)",
	succeeded: "var(--vf-succeeded)",
	trusted: "var(--vf-succeeded)",
	approved: "var(--vf-succeeded)",
	passed: "var(--vf-succeeded)",
	allow: "var(--vf-succeeded)",
	ok: "var(--vf-succeeded)",
	failed: "var(--vf-failed)",
	quarantined: "var(--vf-failed)",
	rejected: "var(--vf-failed)",
	deny: "var(--vf-failed)",
	interrupted: "var(--vf-interrupted)",
	blocked: "var(--vf-interrupted)",
	paused: "var(--vf-interrupted)",
	cancelled: "var(--vf-interrupted)",
	partial: "var(--vf-approval)",
};

export function StatusBadge({ status, label }: { status: string; label?: string }) {
	const color = STATUS_COLORS[status] ?? "var(--vf-text-muted)";
	const isRunning = status === "running";
	return (
		<span
			className="vf-mono inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-[11px] font-medium whitespace-nowrap"
			style={{
				color,
				border: `1px solid ${color}`,
				background: "var(--vf-surface-elevated)",
			}}
		>
			<span
				className={`h-1.5 w-1.5 rounded-full ${isRunning ? "animate-pulse" : ""}`}
				style={{ background: color }}
				aria-hidden="true"
			/>
			{label ?? status}
		</span>
	);
}

export function Panel({
	title,
	actions,
	children,
	className = "",
}: {
	title?: string;
	actions?: ReactNode;
	children: ReactNode;
	className?: string;
}) {
	return (
		<section
			className={`rounded-md p-4 ${className}`}
			style={{ background: "var(--vf-surface)", border: "1px solid var(--vf-border)" }}
		>
			{(title || actions) && (
				<header className="mb-3 flex flex-wrap items-center justify-between gap-2">
					{title && <h2 className="text-sm font-semibold tracking-tight">{title}</h2>}
					{actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
				</header>
			)}
			{children}
		</section>
	);
}

export function ActionButton({
	children,
	onClick,
	variant = "default",
	disabled = false,
	loading = false,
	type = "button",
	className = "",
	title,
	ariaLabel,
}: {
	children: ReactNode;
	onClick?: () => void;
	variant?: "default" | "primary" | "danger" | "amber" | "ghost";
	disabled?: boolean;
	loading?: boolean;
	type?: "button" | "submit";
	className?: string;
	title?: string;
	ariaLabel?: string;
}) {
	const palette: Record<string, { bg: string; fg: string; border: string }> = {
		default: {
			bg: "var(--vf-surface-elevated)",
			fg: "var(--vf-text)",
			border: "var(--vf-border)",
		},
		primary: {
			bg: "var(--vf-accent)",
			fg: "var(--vf-on-accent)",
			border: "var(--vf-accent)",
		},
		danger: {
			bg: "transparent",
			fg: "var(--vf-failed)",
			border: "var(--vf-failed)",
		},
		amber: {
			bg: "var(--vf-approval)",
			fg: "var(--vf-on-approval)",
			border: "var(--vf-approval)",
		},
		ghost: {
			bg: "transparent",
			fg: "var(--vf-text)",
			border: "transparent",
		},
	};
	const style = palette[variant] ?? palette.default;
	const isDisabled = disabled || loading;
	return (
		<button
			type={type}
			disabled={isDisabled}
			aria-busy={loading || undefined}
			aria-label={ariaLabel}
			title={title}
			onClick={onClick}
			className={`inline-flex cursor-pointer items-center justify-center gap-1.5 rounded px-2.5 py-1.5 text-xs font-medium transition-opacity duration-150 hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 ${className}`}
			style={{
				background: style?.bg,
				color: style?.fg,
				border: `1px solid ${style?.border}`,
			}}
		>
			{loading && <Loader2 size={13} className="animate-spin" aria-hidden="true" />}
			{children}
		</button>
	);
}

export function Skeleton({ className = "h-4 w-full" }: { className?: string }) {
	return (
		<div
			aria-hidden="true"
			className={`animate-pulse rounded ${className}`}
			style={{ background: "var(--vf-surface-elevated)" }}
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
			className="flex flex-col items-center justify-center gap-2 rounded-md border border-dashed px-4 py-8 text-center"
			style={{ borderColor: "var(--vf-border)" }}
		>
			{icon && (
				<div style={{ color: "var(--vf-text-muted)" }} aria-hidden="true">
					{icon}
				</div>
			)}
			<div className="text-xs font-semibold">{title}</div>
			{description && (
				<p className="max-w-md text-xs" style={{ color: "var(--vf-text-muted)" }}>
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
			className="flex flex-wrap items-center justify-between gap-2 rounded-md px-3 py-2 text-xs"
			style={{
				background: "var(--vf-failed-tint)",
				border: "1px solid var(--vf-failed)",
				color: "var(--vf-text)",
			}}
		>
			<div className="flex items-center gap-2">
				<AlertCircle size={14} style={{ color: "var(--vf-failed)" }} aria-hidden="true" />
				<span>{message}</span>
			</div>
			{onRetry && (
				<ActionButton variant="danger" onClick={onRetry}>
					{retryLabel ?? "Retry"}
				</ActionButton>
			)}
		</div>
	);
}
