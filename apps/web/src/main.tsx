import "@fontsource/ibm-plex-sans/400.css";
import "@fontsource/ibm-plex-sans/500.css";
import "@fontsource/ibm-plex-sans/600.css";
import "@fontsource/ibm-plex-sans/700.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/500.css";
import "@fontsource/jetbrains-mono/600.css";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { TooltipProvider } from "@vflow/ui";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.js";
import "./index.css";
import { apiClient, useAppStore } from "./store/appStore.js";
import { bootstrapDaemonConnection } from "./store/daemonConnection.js";

const queryClient = new QueryClient({
	defaultOptions: {
		queries: {
			retry: 1,
			refetchOnWindowFocus: false,
		},
	},
});

async function mount(): Promise<void> {
	const inTauri = typeof window !== "undefined" && "__TAURI__" in window;
	const ok = await bootstrapDaemonConnection(apiClient);
	if (inTauri && !ok) {
		useAppStore.getState().setDaemonError("daemon_bootstrap_failed");
	}
	const rootEl = document.getElementById("root");
	if (rootEl) {
		createRoot(rootEl).render(
			<StrictMode>
				<QueryClientProvider client={queryClient}>
					<TooltipProvider>
						<App />
					</TooltipProvider>
				</QueryClientProvider>
			</StrictMode>,
		);
	}
}

void mount();
