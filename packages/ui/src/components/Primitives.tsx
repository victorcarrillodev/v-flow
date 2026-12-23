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
	failed: "var(--vf-failed)",
	quarantined: "var(--vf-failed)",
	rejected: "var(--vf-failed)",
	interrupted: "var(--vf-interrupted)",
	blocked: "var(--vf-interrupted)",
	paused: "var(--vf-interrupted)",
};

export function StatusBadge({ status }: { status: string }) {
	const color = STATUS_COLORS[status] ?? "var(--vf-text-muted)";
	return (
		<span
			className="vf-mono inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-xs font-medium"
			style={{
				color,
				border: `1px solid ${color}`,
				background: "var(--vf-surface-elevated)",
			}}
		>
			<span className="h-1.5 w-1.5 rounded-full" style={{ background: color }} />
			{status}
		</span>
	);
}

export function Panel({
	title,
	actions,
	children,
}: {
	title?: string;
	actions?: ReactNode;
	children: ReactNode;
}) {
	return (
		<section
			className="rounded-md p-4"
			style={{ background: "var(--vf-surface)", border: "1px solid var(--vf-border)" }}
		>
			{(title || actions) && (
				<header className="mb-3 flex items-center justify-between gap-2">
					{title && <h2 className="text-sm font-semibold">{title}</h2>}
					{actions && <div className="flex items-center gap-2">{actions}</div>}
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
	type = "button",
}: {
	children: ReactNode;
	onClick?: () => void;
	variant?: "default" | "primary" | "danger" | "amber";
	disabled?: boolean;
	type?: "button" | "submit";
}) {
	const palette: Record<string, { bg: string; fg: string; border: string }> = {
		default: {
			bg: "var(--vf-surface-elevated)",
			fg: "var(--vf-text)",
			border: "var(--vf-border)",
		},
		primary: { bg: "var(--vf-accent)", fg: "#0b0d10", border: "var(--vf-accent)" },
		danger: { bg: "transparent", fg: "var(--vf-failed)", border: "var(--vf-failed)" },
		amber: { bg: "var(--vf-approval)", fg: "#0b0d10", border: "var(--vf-approval)" },
	};
	const style = palette[variant] ?? palette.default;
	return (
		<button
			type={type}
			disabled={disabled}
			onClick={onClick}
			className="cursor-pointer rounded px-3 py-1.5 text-xs font-medium disabled:opacity-50"
			style={{
				background: style?.bg,
				color: style?.fg,
				border: `1px solid ${style?.border}`,
			}}
		>
			{children}
		</button>
	);
}
