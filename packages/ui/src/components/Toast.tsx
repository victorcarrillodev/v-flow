import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import { create } from "zustand";

export type ToastVariant = "success" | "error" | "warning" | "info";

export interface ToastItem {
	id: string;
	title: string;
	variant: ToastVariant;
}

interface ToastState {
	items: ToastItem[];
	push: (title: string, variant?: ToastVariant) => void;
	dismiss: (id: string) => void;
}

export const useToastStore = create<ToastState>((set) => ({
	items: [],
	push: (title, variant = "info") => {
		const id = `t-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
		set((s) => ({ items: [...s.items.slice(-4), { id, title, variant }] }));
		setTimeout(() => {
			set((s) => ({ items: s.items.filter((i) => i.id !== id) }));
		}, 4500);
	},
	dismiss: (id) => set((s) => ({ items: s.items.filter((i) => i.id !== id) })),
}));

export const toast = {
	success: (msg: string) => useToastStore.getState().push(msg, "success"),
	error: (msg: string) => useToastStore.getState().push(msg, "error"),
	warning: (msg: string) => useToastStore.getState().push(msg, "warning"),
	info: (msg: string) => useToastStore.getState().push(msg, "info"),
};

export function Toaster() {
	const { items, dismiss } = useToastStore();
	if (items.length === 0) return null;
	return (
		<div
			aria-live="polite"
			className="fixed right-4 bottom-4 z-50 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2"
		>
			{items.map((item) => {
				const color =
					item.variant === "success"
						? "var(--vf-succeeded)"
						: item.variant === "error"
							? "var(--vf-failed)"
							: item.variant === "warning"
								? "var(--vf-approval)"
								: "var(--vf-accent)";
				const Icon =
					item.variant === "success"
						? CheckCircle2
						: item.variant === "error" || item.variant === "warning"
							? AlertTriangle
							: Info;
				return (
					<div
						key={item.id}
						role={item.variant === "error" ? "alert" : "status"}
						className="flex items-start gap-2 rounded-md px-3 py-2.5 text-xs shadow-xl"
						style={{
							background: "var(--vf-surface-elevated)",
							border: `1px solid ${color}`,
							color: "var(--vf-text)",
						}}
					>
						<Icon size={15} className="mt-0.5 shrink-0" style={{ color }} aria-hidden="true" />
						<span className="min-w-0 flex-1 break-words">{item.title}</span>
						<button
							type="button"
							aria-label="Dismiss notification"
							onClick={() => dismiss(item.id)}
							className="cursor-pointer opacity-70 hover:opacity-100"
						>
							<X size={13} aria-hidden="true" />
						</button>
					</div>
				);
			})}
		</div>
	);
}
