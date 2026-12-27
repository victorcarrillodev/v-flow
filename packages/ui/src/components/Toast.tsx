import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import { create } from "zustand";
import { IconWell, type SemanticTone, TONE_VARS } from "./Icons.js";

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

const toastTimers = new Map<string, ReturnType<typeof setTimeout>>();

export const useToastStore = create<ToastState>((set) => ({
	items: [],
	push: (title, variant = "info") => {
		const id = `t-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
		set((s) => ({ items: [...s.items.slice(-4), { id, title, variant }] }));
		const timer = setTimeout(() => {
			toastTimers.delete(id);
			set((s) => ({ items: s.items.filter((i) => i.id !== id) }));
		}, 4500);
		toastTimers.set(id, timer);
	},
	dismiss: (id) => {
		const timer = toastTimers.get(id);
		if (timer) {
			clearTimeout(timer);
			toastTimers.delete(id);
		}
		set((s) => ({ items: s.items.filter((i) => i.id !== id) }));
	},
}));

export const toast = {
	success: (msg: string) => useToastStore.getState().push(msg, "success"),
	error: (msg: string) => useToastStore.getState().push(msg, "error"),
	warning: (msg: string) => useToastStore.getState().push(msg, "warning"),
	info: (msg: string) => useToastStore.getState().push(msg, "info"),
};

const VARIANT_TONE: Record<ToastVariant, SemanticTone> = {
	success: "succeeded",
	error: "failed",
	warning: "approval",
	info: "accent",
};

export function Toaster() {
	const { items, dismiss } = useToastStore();
	if (items.length === 0) return null;
	return (
		<div
			aria-live="polite"
			className="fixed right-4 bottom-4 z-50 flex w-96 max-w-[calc(100vw-2rem)] flex-col gap-2"
		>
			{items.map((item) => {
				const tone = VARIANT_TONE[item.variant];
				const v = TONE_VARS[tone];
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
						className="vf-animate-in relative flex items-center gap-2.5 overflow-hidden rounded-md py-2.5 pr-2.5 pl-3.5 text-sm"
						style={{
							background: "var(--vf-surface-elevated)",
							border: `1px solid ${v.border}`,
							boxShadow: "var(--vf-shadow-md)",
							color: "var(--vf-text)",
						}}
					>
						<span
							aria-hidden="true"
							className="absolute inset-y-0 left-0 w-[3px]"
							style={{ background: v.solid }}
						/>
						<IconWell tone={tone} size="sm">
							<Icon size={13} />
						</IconWell>
						<span className="min-w-0 flex-1 break-words font-medium">{item.title}</span>
						<button
							type="button"
							aria-label="Dismiss notification"
							onClick={() => dismiss(item.id)}
							className="vf-btn vf-btn-ghost p-1"
							style={{ color: "var(--vf-text-muted)" }}
						>
							<X size={13} aria-hidden="true" />
						</button>
					</div>
				);
			})}
		</div>
	);
}
