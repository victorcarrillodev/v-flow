import * as Dialog from "@radix-ui/react-dialog";
import * as Tooltip from "@radix-ui/react-tooltip";
import { X } from "lucide-react";
import type { ReactNode } from "react";

export function ModalDialog({
	open,
	onOpenChange,
	title,
	description,
	children,
	maxWidthClass = "max-w-lg",
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	title: string;
	description?: string;
	children: ReactNode;
	maxWidthClass?: string;
}) {
	return (
		<Dialog.Root open={open} onOpenChange={onOpenChange}>
			<Dialog.Portal>
				<Dialog.Overlay className="fixed inset-0 z-50" style={{ background: "rgba(0,0,0,0.62)" }} />
				<Dialog.Content
					aria-describedby={description ? undefined : undefined}
					className={`fixed top-1/2 left-1/2 z-50 w-[calc(100vw-2rem)] -translate-x-1/2 -translate-y-1/2 rounded-md p-5 shadow-2xl ${maxWidthClass}`}
					style={{
						background: "var(--vf-surface)",
						border: "1px solid var(--vf-border-strong)",
						color: "var(--vf-text)",
					}}
				>
					<div className="mb-3 flex items-start justify-between gap-3">
						<div>
							<Dialog.Title className="text-sm font-semibold">{title}</Dialog.Title>
							{description && (
								<Dialog.Description
									className="mt-1 text-xs"
									style={{ color: "var(--vf-text-muted)" }}
								>
									{description}
								</Dialog.Description>
							)}
						</div>
						<Dialog.Close
							aria-label="Close"
							className="cursor-pointer rounded p-1 hover:opacity-80"
							style={{ color: "var(--vf-text-muted)" }}
						>
							<X size={16} aria-hidden="true" />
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
	children,
}: {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	title: string;
	description?: string;
	children: ReactNode;
}) {
	return (
		<Dialog.Root open={open} onOpenChange={onOpenChange}>
			<Dialog.Portal>
				<Dialog.Overlay className="fixed inset-0 z-50" style={{ background: "rgba(0,0,0,0.58)" }} />
				<Dialog.Content
					className="fixed top-0 right-0 z-50 flex h-full w-full max-w-md flex-col shadow-2xl"
					style={{
						background: "var(--vf-surface)",
						borderLeft: "1px solid var(--vf-border-strong)",
						color: "var(--vf-text)",
					}}
				>
					<div
						className="flex items-start justify-between gap-3 px-4 py-3"
						style={{ borderBottom: "1px solid var(--vf-border)" }}
					>
						<div>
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
						<Dialog.Close
							aria-label="Close"
							className="cursor-pointer rounded p-1 hover:opacity-80"
							style={{ color: "var(--vf-text-muted)" }}
						>
							<X size={16} aria-hidden="true" />
						</Dialog.Close>
					</div>
					<div className="flex-1 overflow-auto p-4">{children}</div>
				</Dialog.Content>
			</Dialog.Portal>
		</Dialog.Root>
	);
}

export function TooltipProvider({ children }: { children: ReactNode }) {
	return <Tooltip.Provider delayDuration={200}>{children}</Tooltip.Provider>;
}

export function SimpleTooltip({ label, children }: { label: string; children: ReactNode }) {
	return (
		<Tooltip.Root>
			<Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
			<Tooltip.Portal>
				<Tooltip.Content
					side="right"
					sideOffset={6}
					className="z-50 rounded px-2 py-1 text-xs shadow-lg"
					style={{
						background: "var(--vf-surface-elevated)",
						border: "1px solid var(--vf-border-strong)",
						color: "var(--vf-text)",
					}}
				>
					{label}
				</Tooltip.Content>
			</Tooltip.Portal>
		</Tooltip.Root>
	);
}
