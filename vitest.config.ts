import { defineConfig } from "vitest/config";

export default defineConfig({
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
