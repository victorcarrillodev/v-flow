import * as Dialog from "@radix-ui/react-dialog";
import * as Tooltip from "@radix-ui/react-tooltip";
import { X } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "../lib/cn.js";
import { IconWell, type SemanticTone } from "./Icons.js";

export function ModalDialog({
	open,
	onOpenChange,
	title,
	description,
	icon,
	tone = "accent",
	children,
	maxWidthClass = "max-w-lg",
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	title: string;
	description?: string;
	icon?: ReactNode;
	tone?: SemanticTone;
	children: ReactNode;
	maxWidthClass?: string;
}) {
	return (
		<Dialog.Root open={open} onOpenChange={onOpenChange}>
			<Dialog.Portal>
				<Dialog.Overlay
					className="fixed inset-0 z-50 backdrop-blur-[3px]"
					style={{ background: "var(--vf-scrim)" }}
				/>
				<Dialog.Content
					{...(description ? {} : { "aria-describedby": undefined })}
					className={cn(
						"vf-animate-in fixed top-1/2 left-1/2 z-50 w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 rounded-lg p-5",
						maxWidthClass,
					)}
					style={{
						background: "var(--vf-surface)",
						border: "1px solid var(--vf-border-strong)",
						boxShadow: "var(--vf-shadow-lg)",
						color: "var(--vf-text)",
					}}
				>
					<div
						className="mb-4 flex items-start justify-between gap-3 pb-3"
						style={{ borderBottom: "1px solid var(--vf-border-subtle)" }}
					>
						<div className="flex min-w-0 items-start gap-2.5">
							{icon && (
								<IconWell tone={tone} size="md">
									{icon}
								</IconWell>
							)}
							<div className="min-w-0">
								<Dialog.Title className="text-sm font-semibold">{title}</Dialog.Title>
								{description && (
									<Dialog.Description
										className="mt-1 text-xs leading-relaxed"
										style={{ color: "var(--vf-text-muted)" }}
									>
										{description}
									</Dialog.Description>
								)}
							</div>
						</div>
						<Dialog.Close
							aria-label="Close"
							className="vf-btn vf-btn-ghost p-1.5"
							style={{ color: "var(--vf-text-muted)" }}
						>
							<X size={15} aria-hidden="true" />
						</Dialog.Close>
					</div>
					{children}
				</Dialog.Content>
			</Dialog.Portal>
		</Dialog.Root>
	);
}

export function SlideDrawer({
	open,
	onOpenChange,
	title,
	description,
	icon,
	tone = "approval",
	children,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	title: string;
	description?: string;
	icon?: ReactNode;
	tone?: SemanticTone;
	children: ReactNode;
}) {
	return (
		<Dialog.Root open={open} onOpenChange={onOpenChange}>
			<Dialog.Portal>
				<Dialog.Overlay
					className="fixed inset-0 z-50 backdrop-blur-[3px]"
					style={{ background: "var(--vf-scrim)" }}
				/>
				<Dialog.Content
					{...(description ? {} : { "aria-describedby": undefined })}
					className="fixed top-0 right-0 z-50 flex h-full w-full max-w-md flex-col"
					style={{
						background: "var(--vf-surface)",
						borderLeft: "1px solid var(--vf-border-strong)",
						boxShadow: "var(--vf-shadow-lg)",
						color: "var(--vf-text)",
					}}
				>
					<div
						className="vf-panel-header flex items-start justify-between gap-3 px-4 py-3.5"
						style={{ borderBottom: "1px solid var(--vf-border)" }}
					>
						<div className="flex min-w-0 items-center gap-2.5">
							{icon && (
								<IconWell tone={tone} size="md">
									{icon}
								</IconWell>
							)}
							<div className="min-w-0">
								<Dialog.Title className="text-sm font-semibold">{title}</Dialog.Title>
								{description && (
									<Dialog.Description
										className="mt-0.5 text-xs"
										style={{ color: "var(--vf-text-muted)" }}
									>
										{description}
									</Dialog.Description>
								)}
							</div>
						</div>
						<Dialog.Close
							aria-label="Close"
							className="vf-btn vf-btn-ghost p-1.5"
							style={{ color: "var(--vf-text-muted)" }}
						>
							<X size={15} aria-hidden="true" />
						</Dialog.Close>
					</div>
					<div className="flex-1 overflow-auto p-4">{children}</div>
				</Dialog.Content>
			</Dialog.Portal>
		</Dialog.Root>
	);
}

export function TooltipProvider({ children }: { children: ReactNode }) {
	return <Tooltip.Provider delayDuration={180}>{children}</Tooltip.Provider>;
}

export function SimpleTooltip({ label, children }: { label: string; children: ReactNode }) {
	return (
		<Tooltip.Root>
			<Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
			<Tooltip.Portal>
				<Tooltip.Content
					side="right"
					sideOffset={8}
					className="z-50 rounded-md px-2.5 py-1 text-xs font-medium"
					style={{
						background: "var(--vf-surface-elevated)",
						border: "1px solid var(--vf-border-strong)",
						boxShadow: "var(--vf-shadow-md)",
						color: "var(--vf-text)",
					}}
				>
					{label}
				</Tooltip.Content>
			</Tooltip.Portal>
		</Tooltip.Root>
	);
}
