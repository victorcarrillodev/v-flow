import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

function readLocalAuthToken(): string | undefined {
	const configDir =
		process.env.VFLOW_CONFIG_DIR?.trim() ||
		(process.env.XDG_CONFIG_HOME?.trim()
			? path.join(process.env.XDG_CONFIG_HOME.trim(), "vflow")
			: path.join(os.homedir(), ".config", "vflow"));
	const tokenPath = path.join(configDir, "auth.token");
	try {
		const token = fs.readFileSync(tokenPath, "utf8").trim();
		return token.length > 0 ? token : undefined;
	} catch {
		return undefined;
	}
}

const daemonTarget = process.env.VFLOW_DAEMON_URL?.trim() || "http://127.0.0.1:47890";

export default defineConfig({
	plugins: [react(), tailwindcss()],
	resolve: {
		alias: {
			"@vflow/api-client": path.resolve(
				import.meta.dirname,
				"../../packages/api-client/src/index.ts",
			),
			"@vflow/ui": path.resolve(import.meta.dirname, "../../packages/ui/src/index.ts"),
			"@vflow/workflow-schema": path.resolve(
				import.meta.dirname,
				"../../packages/workflow-schema/src/index.ts",
			),
		},
	},
	server: {
		host: "127.0.0.1",
		port: 5173,
		proxy: {
			"/api": {
				target: daemonTarget,
				ws: true,
				configure: (proxy) => {
					const attachAuthHeader = (proxyReq: {
						getHeader: (name: string) => unknown;
						setHeader: (name: string, value: string) => void;
					}) => {
						if (!proxyReq.getHeader("authorization")) {
							const token = readLocalAuthToken();
							if (token) {
								proxyReq.setHeader("Authorization", `Bearer ${token}`);
							}
						}
					};
					proxy.on("proxyReq", attachAuthHeader);
					proxy.on("proxyReqWs", attachAuthHeader);
				},
			},
		},
	},
	build: {
		outDir: "dist",
		emptyOutDir: true,
	},
});
