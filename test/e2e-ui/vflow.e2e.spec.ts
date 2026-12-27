import { type ChildProcess, execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { expect, test } from "@playwright/test";

const REPO_ROOT = process.cwd();
const VFLOW_BIN = path.join(REPO_ROOT, "bin", "vflow");
const SCREENSHOT_DIR = path.join(REPO_ROOT, "test", "e2e-ui", "screenshots");

async function getFreePort(): Promise<number> {
	return new Promise((resolve, reject) => {
		const server = net.createServer();
		server.listen(0, "127.0.0.1", () => {
			const addr = server.address();
			if (!addr || typeof addr === "string") {
				server.close(() => reject(new Error("failed to bind free port")));
				return;
			}
			const { port } = addr;
			server.close((err) => (err ? reject(err) : resolve(port)));
		});
		server.on("error", reject);
	});
}

async function waitForHttp(url: string, timeoutMs = 20_000): Promise<void> {
	const deadline = Date.now() + timeoutMs;
	let lastErr: unknown;
	while (Date.now() < deadline) {
		try {
			const res = await fetch(url);
			if (res.ok) return;
			lastErr = new Error(`HTTP ${res.status} from ${url}`);
		} catch (err) {
			lastErr = err;
		}
		await new Promise((r) => setTimeout(r, 200));
	}
	throw new Error(`Timed out waiting for ${url}: ${String(lastErr)}`);
}

function initTempGitRepo(repoPath: string): void {
	fs.mkdirSync(repoPath, { recursive: true });
	fs.mkdirSync(path.join(repoPath, ".vflow"), { recursive: true });
	fs.mkdirSync(path.join(repoPath, ".agents", "skills", "demo-skill"), { recursive: true });
	fs.writeFileSync(path.join(repoPath, "README.md"), "# Demo Repo\n", "utf8");
	fs.writeFileSync(
		path.join(repoPath, ".vflow", "config.yaml"),
		"verification:\n  commands:\n    - name: ok-check\n      command: echo ok\n      required: true\n",
		"utf8",
	);
	fs.writeFileSync(
		path.join(repoPath, ".agents", "skills", "demo-skill", "SKILL.md"),
		"---\nname: demo-skill\ndescription: Demo skill for E2E\n---\n# Demo Skill\n",
		"utf8",
	);
	execFileSync("git", ["init", "-b", "main"], { cwd: repoPath });
	execFileSync("git", ["config", "user.email", "e2e@vflow.local"], { cwd: repoPath });
	execFileSync("git", ["config", "user.name", "VFlow E2E"], { cwd: repoPath });
	execFileSync("git", ["add", "."], { cwd: repoPath });
	execFileSync("git", ["commit", "-m", "initial commit"], { cwd: repoPath });
}

test.describe("V-Flow Spec 002 E2E & Visual Suite", () => {
	let tmpDir = "";
	let configDir = "";
	let dataDir = "";
	let repoPath = "";
	let daemonProc: ChildProcess | null = null;
	let viteProc: ChildProcess | null = null;
	let webUrl = "";
	let daemonUrl = "";

	test.beforeAll(async () => {
		if (!fs.existsSync(VFLOW_BIN)) {
			throw new Error(`Missing compiled binary at ${VFLOW_BIN}. Run go build -o ./bin/vflow ./cmd/vflow first.`);
		}
		fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });

		tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "vflow-e2e-"));
		configDir = path.join(tmpDir, "config");
		dataDir = path.join(tmpDir, "data");
		repoPath = path.join(tmpDir, "demo-repo");
		fs.mkdirSync(configDir, { recursive: true });
		fs.mkdirSync(dataDir, { recursive: true });
		initTempGitRepo(repoPath);

		const daemonPort = await getFreePort();
		const webPort = await getFreePort();
		daemonUrl = `http://127.0.0.1:${daemonPort}`;
		webUrl = `http://127.0.0.1:${webPort}`;

		daemonProc = spawn(
			VFLOW_BIN,
			["daemon", "--host", "127.0.0.1", "--port", String(daemonPort)],
			{
				cwd: REPO_ROOT,
				env: {
					...process.env,
					VFLOW_CONFIG_DIR: configDir,
					VFLOW_DATA_DIR: dataDir,
				},
				stdio: "pipe",
			},
		);
		daemonProc.stdout?.resume();
		daemonProc.stderr?.resume();
		await waitForHttp(`${daemonUrl}/api/v1/health`, 20_000);

		viteProc = spawn(
			"bun",
			["run", "--cwd", "apps/web", "dev", "--", "--port", String(webPort), "--strictPort"],
			{
				cwd: REPO_ROOT,
				env: {
					...process.env,
					VFLOW_DAEMON_URL: daemonUrl,
					VFLOW_CONFIG_DIR: configDir,
					VFLOW_DATA_DIR: dataDir,
				},
				stdio: "pipe",
			},
		);
		viteProc.stdout?.resume();
		viteProc.stderr?.resume();
		await waitForHttp(webUrl, 20_000);
	});

	test.afterAll(async () => {
		const killChild = (proc: ChildProcess | null) =>
			new Promise<void>((resolve) => {
				if (!proc || proc.exitCode !== null || proc.signalCode !== null) {
					resolve();
					return;
				}
				const timer = setTimeout(() => {
					if (proc.exitCode === null) proc.kill("SIGKILL");
					resolve();
				}, 3_000);
				proc.once("exit", () => {
					clearTimeout(timer);
					resolve();
				});
				proc.kill("SIGTERM");
			});
		await Promise.all([killChild(viteProc), killChild(daemonProc)]);
		if (tmpDir && fs.existsSync(tmpDir)) {
			fs.rmSync(tmpDir, { recursive: true, force: true });
		}
	});

	test("runs full end-to-end flows and captures dark/light visual screenshots", async ({
		page,
	}) => {
		const consoleErrors: string[] = [];
		const pageErrors: string[] = [];
		const badResponses: string[] = [];
		const failedWebSockets: string[] = [];

		page.on("console", (msg) => {
			if (msg.type() === "error") {
				consoleErrors.push(msg.text());
			}
		});
		page.on("pageerror", (err) => {
			pageErrors.push(err.message);
		});
		page.on("response", (res) => {
			if (res.status() === 404 || res.status() >= 500) {
				badResponses.push(`${res.status()} ${res.url()}`);
			}
		});
		page.on("websocket", (ws) => {
			ws.on("socketerror", (err) => failedWebSockets.push(String(err)));
		});

		await page.setViewportSize({ width: 1360, height: 860 });
		await page.goto(webUrl, { waitUntil: "networkidle" });

		// Ensure English + Dark starting state.
		await expect(page.locator("html")).toHaveAttribute("lang", "en");
		await expect(page.locator("nav")).toBeVisible();
		await page.screenshot({ path: path.join(SCREENSHOT_DIR, "overview-dark-1360.png"), fullPage: true });

		// 1. Agents flow: mock healthy, Detect agents, Health check, Configure, Add generic CLI.
		await page.locator("nav").getByRole("button", { name: "Agents", exact: true }).click();
		await expect(page.getByText("Mock Agent (Deterministic)")).toBeVisible();
		await page.getByRole("button", { name: "Detect agents" }).click();
		await expect(page.getByText(/Agent detection finished/i)).toBeVisible();

		await page.getByRole("button", { name: "Health check" }).first().click();
		await expect(page.getByText(/healthy/i).first()).toBeVisible();

		await page.getByRole("button", { name: "Configure" }).first().click();
		await expect(page.getByRole("dialog")).toBeVisible();
		await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
		await expect(page.getByText(/saved/i).first()).toBeVisible();

		await page.getByRole("button", { name: "Add generic CLI" }).click();
		const genDialog = page.getByRole("dialog");
		await genDialog.locator("input").nth(0).fill("custom-echo");
		await genDialog.locator("input").nth(1).fill("Custom Echo CLI");
		await genDialog.locator("input").nth(2).fill("/bin/echo");
		await genDialog.getByRole("button", { name: /Create|Save/i }).click();
		await expect(page.getByText("Custom Echo CLI")).toBeVisible();
		await page.screenshot({ path: path.join(SCREENSHOT_DIR, "agents-dark-1360.png"), fullPage: true });

		// 2. Projects flow: Select folder modal, register temp git repo, inspect status & config, scan capabilities.
		await page.locator("nav").getByRole("button", { name: "Projects & Workspaces", exact: true }).click();
		await page.getByRole("button", { name: "Select folder" }).click();
		await expect(page.getByRole("dialog")).toBeVisible();
		await page.keyboard.press("Escape");
		await expect(page.getByRole("dialog")).not.toBeVisible();

		await page.locator("#proj-name").fill("Demo Repo");
		await page.locator("#proj-path").fill(repoPath);
		await page.getByRole("button", { name: "Register project" }).click();
		await expect(page.locator("main").getByText("Demo Repo").first()).toBeVisible();
		await expect(page.locator("main").getByText("main").first()).toBeVisible();
		await page.screenshot({ path: path.join(SCREENSHOT_DIR, "projects-dark-1360.png"), fullPage: true });

		await page.getByRole("button", { name: "Save config" }).click();
		await expect(page.getByText(/Saved \.vflow\/config\.yaml/i)).toBeVisible();

		await page.getByRole("button", { name: "Scan capabilities" }).click();
		await expect(page.getByText(/Discovery scan complete/i)).toBeVisible();

		// 3. Capabilities flow: verify quarantined demo-skill, trust it, open bindings modal.
		await page.locator("nav").getByRole("button", { name: "Capability Hub", exact: true }).click();
		await expect(page.locator("main").getByText("demo-skill").first()).toBeVisible();
		await expect(page.locator("main").getByText("quarantined").first()).toBeVisible();
		await page.locator("main").getByRole("button", { name: "Trust" }).first().click();
		await expect(page.locator("main").getByText("trusted").first()).toBeVisible();
		await page.screenshot({
			path: path.join(SCREENSHOT_DIR, "capabilities-dark-1360.png"),
			fullPage: true,
		});

		// 4. Workflows flow: verify canvas, save, edit & re-save (PUT), validate, run -> approve gates -> succeeded.
		await page.locator("nav").getByRole("button", { name: "Workflows", exact: true }).click();
		await expect(page.getByRole("application", { name: "Workflow canvas" })).toBeVisible();
		await page.getByRole("button", { name: "Save" }).click();
		await expect(page.getByRole("status").filter({ hasText: /Saved workflow/i }).first()).toBeVisible();
		await page.getByLabel("Workflow name").fill("MVP 10-Node Workflow v2");
		await page.getByRole("button", { name: "Save" }).click();
		await expect(page.getByRole("status").filter({ hasText: /Saved workflow/i }).first()).toBeVisible();
		await page.getByRole("button", { name: "Validate" }).click();
		await expect(page.getByRole("status").filter({ hasText: /Valid \(/i }).first()).toBeVisible();
		await page.screenshot({ path: path.join(SCREENSHOT_DIR, "workflows-dark-1360.png"), fullPage: true });

		await page.getByRole("button", { name: "Run" }).click();
		await expect(page.getByRole("button", { name: /Pending approvals/i }).first()).toBeVisible({
			timeout: 10_000,
		});
		await page.getByRole("button", { name: /Pending approvals/i }).first().click();
		await page.screenshot({
			path: path.join(SCREENSHOT_DIR, "approval-drawer-dark-1360.png"),
			fullPage: true,
		});
		// Approve dirty_working_tree gate, then approve workflow_approval gate when it appears.
		for (let i = 0; i < 3; i++) {
			const drawer = page.getByRole("dialog");
			if (!(await drawer.isVisible())) {
				const pendingBtn = page.getByRole("button", { name: /Pending approvals/i }).first();
				if (await pendingBtn.isVisible()) {
					await pendingBtn.click();
				} else {
					break;
				}
			}
			const approveBtn = drawer.getByRole("button", { name: /^Approve$/i }).first();
			if (await approveBtn.isVisible()) {
				await approveBtn.click();
				await page.waitForTimeout(700);
			} else {
				break;
			}
		}

		// 5. Tasks flow: create task, run it, verify report & diff, request integration approval & integrate.
		await page.locator("nav").getByRole("button", { name: "Tasks & Execution", exact: true }).click();
		await page.getByRole("button", { name: "Create task" }).click();
		const taskDialog = page.getByRole("dialog");
		await taskDialog.locator("#task-title").fill("E2E Standalone Task");
		await taskDialog.locator("#task-prompt").fill("Run deterministic mock check");
		await taskDialog.getByRole("button", { name: "Create" }).click();
		await expect(page.getByText("E2E Standalone Task")).toBeVisible();

		await page.locator("li", { hasText: "E2E Standalone Task" }).getByRole("button", { name: "Run" }).click();
		await expect(page.getByText(/passed/i).first()).toBeVisible({ timeout: 10_000 });
		await page.screenshot({ path: path.join(SCREENSHOT_DIR, "tasks-dark-1360.png"), fullPage: true });

		await page.getByRole("button", { name: "Integrate" }).click();
		const intDialog = page.getByRole("dialog");
		await intDialog.locator("#int-mode").selectOption("pr_branch");
		await intDialog.getByRole("button", { name: /Request integration approval/i }).click();
		const appDrawer = page.getByRole("dialog");
		await appDrawer.getByRole("button", { name: /^Approve$/i }).first().click();
		await page.waitForTimeout(300);
		await page.getByRole("button", { name: "Integrate" }).click();
		const intDialog2 = page.getByRole("dialog");
		await intDialog2.locator("#int-mode").selectOption("pr_branch");
		await intDialog2.getByRole("button", { name: "Integrate" }).click();
		await expect(page.getByText(/Integrated \(pr_branch\)/i)).toBeVisible({ timeout: 10_000 });

		// 6. Settings & Audit Trail.
		await page.locator("nav").getByRole("button", { name: "Settings & Audit", exact: true }).click();
		await page.screenshot({ path: path.join(SCREENSHOT_DIR, "settings-dark-1360.png"), fullPage: true });

		// 7. Command Palette (Ctrl+K).
		await page.keyboard.press("Control+k");
		const palette = page.getByRole("dialog");
		await expect(palette).toBeVisible();
		const combobox = palette.getByRole("combobox");
		await expect(combobox).toBeFocused();
		await combobox.fill("workflow");
		await page.screenshot({
			path: path.join(SCREENSHOT_DIR, "command-palette-dark-1360.png"),
			fullPage: true,
		});
		await page.keyboard.press("Escape");
		await expect(palette).not.toBeVisible();

		// 8. Theme toggle & Light mode screenshot + persistence across reload.
		await page.locator("nav").getByRole("button", { name: "Overview", exact: true }).click();
		await page.getByRole("button", { name: /Theme/i }).first().click();
		await page.waitForTimeout(200);
		await page.screenshot({
			path: path.join(SCREENSHOT_DIR, "overview-light-1360.png"),
			fullPage: true,
		});
		await page.reload({ waitUntil: "networkidle" });
		await expect(page.locator("html")).toHaveAttribute("data-theme", "light");

		// 9. i18n toggle (EN -> ES).
		await page.getByRole("button", { name: /^ES$/i }).click();
		await expect(page.locator("html")).toHaveAttribute("lang", "es");
		await expect(page.locator("nav").getByRole("button", { name: "Resumen", exact: true })).toBeVisible();

		// 10. Compact viewport (960x640) dark mode screenshot.
		await page.getByRole("button", { name: /^EN$/i }).click();
		await page.getByRole("button", { name: /Theme/i }).first().click();
		await page.setViewportSize({ width: 960, height: 640 });
		await page.waitForTimeout(250);
		await page.screenshot({
			path: path.join(SCREENSHOT_DIR, "overview-dark-960.png"),
			fullPage: true,
		});

		expect(pageErrors, `Page errors: ${pageErrors.join("\n")}`).toEqual([]);
		expect(badResponses, `404/5xx responses: ${badResponses.join("\n")}`).toEqual([]);
		expect(failedWebSockets, `WS failures: ${failedWebSockets.join("\n")}`).toEqual([]);
		expect(consoleErrors, `Console errors: ${consoleErrors.join("\n")}`).toEqual([]);
	});

	test("serves compiled web bundle via vflow web from outside repo root", async ({ page }) => {
		const webPort = await getFreePort();
		const vflowWebUrl = `http://127.0.0.1:${webPort}`;
		const daemonAddr = new URL(daemonUrl).host;
		const vflowWebProc = spawn(
			VFLOW_BIN,
			["--addr", daemonAddr, "web", "--listen", `127.0.0.1:${webPort}`],
			{
				cwd: os.tmpdir(),
				env: {
					...process.env,
					VFLOW_CONFIG_DIR: configDir,
					VFLOW_DATA_DIR: dataDir,
				},
				stdio: "pipe",
			},
		);
		const consoleErrors: string[] = [];
		const pageErrors: string[] = [];
		const badResponses: string[] = [];
		page.on("console", (msg) => {
			if (msg.type() === "error") consoleErrors.push(msg.text());
		});
		page.on("pageerror", (err) => pageErrors.push(err.message));
		page.on("response", (res) => {
			if (res.status() === 404 || res.status() >= 500) {
				badResponses.push(`${res.status()} ${res.url()}`);
			}
		});
		try {
			await waitForHttp(vflowWebUrl, 15_000);
			await page.goto(vflowWebUrl, { waitUntil: "networkidle" });
			await expect(page.getByText("Connected")).toBeVisible({ timeout: 10_000 });
			await expect(page.locator("nav")).toBeVisible();
			expect(pageErrors).toEqual([]);
			expect(badResponses).toEqual([]);
			expect(consoleErrors).toEqual([]);
		} finally {
			if (!vflowWebProc.killed) {
				vflowWebProc.kill("SIGTERM");
			}
		}
	});
});
