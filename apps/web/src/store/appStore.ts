import { type DomainEvent, VFlowClient } from "@vflow/api-client";
import type { Locale } from "@vflow/ui";
import { create } from "zustand";

export type SectionId =
	"overview" | "projects" | "tasks" | "workflows" | "agents" | "capabilities" | "settings";

interface AppState {
	section: SectionId;
	theme: "dark" | "light";
	locale: Locale;
	paletteOpen: boolean;
	wsState: "connecting" | "open" | "closed";
	selectedProjectId: string;
	selectedRunId: string;
	liveEvents: DomainEvent[];
	setSection: (s: SectionId) => void;
	toggleTheme: () => void;
	toggleLocale: () => void;
	setPaletteOpen: (open: boolean) => void;
	setWsState: (state: "connecting" | "open" | "closed") => void;
	setSelectedProjectId: (id: string) => void;
	setSelectedRunId: (id: string) => void;
	pushEvent: (evt: DomainEvent) => void;
}

export const useAppStore = create<AppState>((set) => ({
	section: "overview",
	theme: "dark",
	locale: "en",
	paletteOpen: false,
	wsState: "closed",
	selectedProjectId: "",
	selectedRunId: "",
	liveEvents: [],
	setSection: (section) => set({ section }),
	toggleTheme: () =>
		set((s) => {
			const next = s.theme === "dark" ? "light" : "dark";
			if (typeof document !== "undefined") {
				document.documentElement.setAttribute("data-theme", next);
			}
			return { theme: next };
		}),
	toggleLocale: () => set((s) => ({ locale: s.locale === "en" ? "es" : "en" })),
	setPaletteOpen: (paletteOpen) => set({ paletteOpen }),
	setWsState: (wsState) => set({ wsState }),
	setSelectedProjectId: (selectedProjectId) => set({ selectedProjectId }),
	setSelectedRunId: (selectedRunId) => set({ selectedRunId }),
	pushEvent: (evt) =>
		set((s) => ({
			liveEvents: [evt, ...s.liveEvents].slice(0, 200),
		})),
}));

export const apiClient = new VFlowClient({
	baseUrl: typeof window !== "undefined" ? window.location.origin : "http://127.0.0.1:47890",
});
