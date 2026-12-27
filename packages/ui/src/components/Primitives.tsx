import { AlertCircle, Inbox, Loader2 } from "lucide-react";
import { type ComponentPropsWithoutRef, forwardRef, type ReactNode } from "react";
import { cn } from "../lib/cn.js";
import { getStatusMeta, IconWell, type SemanticTone, StatusIcon, TONE_VARS } from "./Icons.js";

export function StatusBadge({ status, label }: { status: string; label?: string }) {
	const meta = getStatusMeta(status);
	const v = TONE_VARS[meta.tone];
	return (
		<span
			className="vf-badge vf-mono"
			style={{
				color: v.on,
				background: v.solid,
				border: "none",
			}}
		>
			{meta.pulse ? (
				<span
					className="h-1.5 w-1.5 shrink-0 animate-pulse rounded-full"
					style={{ background: v.on }}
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
	bodyClassName,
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
	bodyClassName?: string;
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
								{title && <h2 className="vf-type-section-title truncate">{title}</h2>}
								{count !== undefined && (
									<span
										className="vf-mono vf-tabular rounded-full px-2 py-0.5 text-xs font-semibold"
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
							{description && <p className="vf-type-subtitle mt-0.5 truncate">{description}</p>}
						</div>
					</div>
					{actions && <div className="flex flex-wrap items-center gap-1.5">{actions}</div>}
				</header>
			)}
			<div className={cn(noPadding ? "" : "p-4", bodyClassName)}>{children}</div>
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
	sm: "px-2.5 py-1 text-[13px]",
	md: "px-3 py-1.5 text-[13.5px]",
};

export type ActionButtonProps = ComponentPropsWithoutRef<"button"> & {
	children: ReactNode;
	icon?: ReactNode;
	variant?: "default" | "primary" | "amber" | "success" | "danger" | "ghost";
	size?: "sm" | "md";
	loading?: boolean;
	ariaLabel?: string;
};

export const ActionButton = forwardRef<HTMLButtonElement, ActionButtonProps>(function ActionButton(
	{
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
		"aria-label": nativeAriaLabel,
		...rest
	},
	ref,
) {
	const isDisabled = disabled || loading;
	return (
		<button
			ref={ref}
			type={type}
			disabled={isDisabled}
			aria-busy={loading || undefined}
			aria-label={ariaLabel ?? nativeAriaLabel}
			title={title}
			onClick={onClick}
			className={cn("vf-btn", BUTTON_VARIANTS[variant], BUTTON_SIZES[size], className)}
			{...rest}
		>
			{loading ? <Loader2 size={13} className="animate-spin" aria-hidden="true" /> : icon}
			{children}
		</button>
	);
});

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
			<div className="vf-type-card-title">{title}</div>
			{description && <p className="vf-type-body-alt max-w-md">{description}</p>}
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
			className="flex flex-wrap items-center justify-between gap-2.5 rounded-md px-3.5 py-2.5 text-sm"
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
