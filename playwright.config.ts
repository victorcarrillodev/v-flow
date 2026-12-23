import { defineConfig } from "@playwright/test";

export default defineConfig({
	testDir: "test/e2e-ui",
	workers: 1,
	retries: 0,
	timeout: 90_000,
	reporter: "list",
	use: {
		headless: true,
	},
});
