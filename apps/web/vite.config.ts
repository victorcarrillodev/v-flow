import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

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
				target: "http://127.0.0.1:47890",
				ws: true,
			},
		},
	},
	build: {
		outDir: "dist",
		emptyOutDir: true,
	},
});
