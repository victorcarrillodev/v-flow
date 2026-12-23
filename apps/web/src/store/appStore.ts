import { type DomainEvent, VFlowClient } from "@vflow/api-client";
import type { Locale } from "@vflow/ui";
import { create } from "zustand";

export type SectionId =
	"overview" | "projects" | "tasks" | "workflows" | "agents" | "capabilities" | "settings";

function readStorage(key: string): string | null {
	if (typeof window === "undefined") return null;
	try {
		return window.localStorage.getItem(key);
	} catch {
		return null;
	}
}

function writeStorage(key: string, value: string): void {
	if (typeof window === "undefined") return;
	try {
		window.localStorage.setItem(key, value);
	} catch {
		// Ignore storage quota or sandbox restrictions.
	}
}

export function detectRuntimeActor(): string {
	if (typeof window !== "undefined" && "__TAURI__" in window) {
		return "desktop:local";
	}
	return "web:local";
}

const initialTheme = readStorage("vflow.theme") === "light" ? "light" : "dark";
const initialLocale: Locale = readStorage("vflow.locale") === "es" ? "es" : "en";
const initialSidebarCollapsed = readStorage("vflow.sidebarCollapsed") === "true";
const initialProjectId = readStorage("vflow.selectedProjectId") ?? "";

export function applyDocumentPreferences(theme: "dark" | "light", locale: Locale): void {
	if (typeof document === "undefined") return;
	document.documentElement.setAttribute("data-theme", theme);
	document.documentElement.lang = locale;
}

applyDocumentPreferences(initialTheme, initialLocale);

interface AppState {
	section: SectionId;
	theme: "dark" | "light";
	locale: Locale;
	sidebarCollapsed: boolean;
	paletteOpen: boolean;
	wsState: "connecting" | "open" | "closed";
	daemonError: string | null;
	approvalDrawerOpen: boolean;
	selectedApprovalId: string | null;
	selectedProjectId: string;
	selectedRunId: string;
	liveEvents: DomainEvent[];
	setSection: (s: SectionId) => void;
	toggleTheme: () => void;
	toggleLocale: () => void;
	toggleSidebar: () => void;
	setSidebarCollapsed: (collapsed: boolean) => void;
	setPaletteOpen: (open: boolean) => void;
	setWsState: (state: "connecting" | "open" | "closed") => void;
	setDaemonError: (err: string | null) => void;
	openApprovalDrawer: (approvalId?: string | null) => void;
	closeApprovalDrawer: () => void;
	setSelectedProjectId: (id: string) => void;
	setSelectedRunId: (id: string) => void;
	pushEvent: (evt: DomainEvent) => void;
}

export const useAppStore = create<AppState>((set) => ({
	section: "overview",
	theme: initialTheme,
	locale: initialLocale,
	sidebarCollapsed: initialSidebarCollapsed,
	paletteOpen: false,
	wsState: "closed",
	daemonError: null,
	approvalDrawerOpen: false,
	selectedApprovalId: null,
	selectedProjectId: initialProjectId,
	selectedRunId: "",
	liveEvents: [],
	setSection: (section) => set({ section }),
	toggleTheme: () =>
		set((s) => {
			const next = s.theme === "dark" ? "light" : "dark";
			writeStorage("vflow.theme", next);
			applyDocumentPreferences(next, s.locale);
			return { theme: next };
		}),
	toggleLocale: () =>
		set((s) => {
			const next: Locale = s.locale === "en" ? "es" : "en";
			writeStorage("vflow.locale", next);
			applyDocumentPreferences(s.theme, next);
			return { locale: next };
		}),
	toggleSidebar: () =>
		set((s) => {
			const next = !s.sidebarCollapsed;
			writeStorage("vflow.sidebarCollapsed", String(next));
			return { sidebarCollapsed: next };
		}),
	setSidebarCollapsed: (sidebarCollapsed) => {
		writeStorage("vflow.sidebarCollapsed", String(sidebarCollapsed));
		set({ sidebarCollapsed });
	},
	setPaletteOpen: (paletteOpen) => set({ paletteOpen }),
	setWsState: (wsState) => set({ wsState }),
	setDaemonError: (daemonError) => set({ daemonError }),
	openApprovalDrawer: (approvalId = null) =>
		set({ approvalDrawerOpen: true, selectedApprovalId: approvalId }),
	closeApprovalDrawer: () => set({ approvalDrawerOpen: false, selectedApprovalId: null }),
	setSelectedProjectId: (selectedProjectId) => {
		writeStorage("vflow.selectedProjectId", selectedProjectId);
		set({ selectedProjectId });
	},
	setSelectedRunId: (selectedRunId) => set({ selectedRunId }),
	pushEvent: (evt) =>
		set((s) => ({
			liveEvents: [evt, ...s.liveEvents].slice(0, 250),
		})),
}));

export const apiClient = new VFlowClient({
	baseUrl: typeof window !== "undefined" ? window.location.origin : "http://127.0.0.1:47890",
});
