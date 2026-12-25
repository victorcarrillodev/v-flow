import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
	resolve: {
		alias: {
			"@vflow/api-client": path.resolve(import.meta.dirname, "packages/api-client/src/index.ts"),
			"@vflow/ui": path.resolve(import.meta.dirname, "packages/ui/src/index.ts"),
			"@vflow/workflow-schema": path.resolve(
				import.meta.dirname,
				"packages/workflow-schema/src/index.ts",
			),
		},
	},
	test: {
		exclude: [
			"test/e2e-ui/**",
			"playwright-report/**",
			"test-results/**",
			"**/node_modules/**",
			"**/dist/**",
		],
	},
});
