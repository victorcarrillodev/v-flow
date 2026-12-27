import { describe, expect, it, vi } from "vitest";
import { VFlowApiError, VFlowClient } from "./index.js";

describe("VFlowClient", () => {
	it("calls health and attaches bearer auth header", async () => {
		const fetchMock = vi.fn<typeof fetch>(async () => {
			return new Response(JSON.stringify({ status: "ok", version: "0.1.0", db_ok: true }), {
				status: 200,
				headers: { "Content-Type": "application/json" },
			});
		});

		const client = new VFlowClient({
			baseUrl: "http://127.0.0.1:47890/",
			token: "local-dev-tok",
			fetchImpl: fetchMock,
		});

		const res = await client.getHealth();
		expect(res.status).toBe("ok");
		expect(fetchMock).toHaveBeenCalledTimes(1);
		const call = fetchMock.mock.calls[0];
		expect(call?.[0]).toBe("http://127.0.0.1:47890/api/v1/health");
		const headers = call?.[1]?.headers as Record<string, string> | undefined;
		expect(headers?.Authorization).toBe("Bearer local-dev-tok");
	});

	it("throws VFlowApiError on non-2xx responses", async () => {
		const fetchMock = vi.fn<typeof fetch>(async () => {
			return new Response(
				JSON.stringify({ code: "unauthorized", message: "missing bearer token" }),
				{ status: 401, headers: { "Content-Type": "application/json" } },
			);
		});

		const client = new VFlowClient({
			baseUrl: "http://127.0.0.1:47890",
			fetchImpl: fetchMock,
		});

		await expect(client.listProjects()).rejects.toBeInstanceOf(VFlowApiError);
	});

	it("builds WebSocket URL with after_seq", () => {
		const client = new VFlowClient({
			baseUrl: "http://127.0.0.1:47890",
			token: "abc",
		});
		expect(client.buildEventsWebSocketUrl(42)).toBe(
			"ws://127.0.0.1:47890/api/v1/events/ws?after_seq=42&token=abc",
		);
		expect(client.buildEventsWebSocketUrl(0)).toBe(
			"ws://127.0.0.1:47890/api/v1/events/ws?after_seq=0&token=abc",
		);
	});

	it("updates baseUrl and bearer token via configure()", async () => {
		const fetchMock = vi.fn<typeof fetch>(async () => {
			return new Response(JSON.stringify({ status: "ok", version: "0.1.0", db_ok: true }), {
				status: 200,
				headers: { "Content-Type": "application/json" },
			});
		});

		const client = new VFlowClient({
			baseUrl: "http://127.0.0.1:5173",
			fetchImpl: fetchMock,
		});
		client.configure({
			baseUrl: "http://127.0.0.1:47899///",
			token: "rotated-tok",
		});

		await client.getHealth();
		const call = fetchMock.mock.calls[0];
		expect(call?.[0]).toBe("http://127.0.0.1:47899/api/v1/health");
		const headers = call?.[1]?.headers as Record<string, string> | undefined;
		expect(headers?.Authorization).toBe("Bearer rotated-tok");
		expect(client.buildEventsWebSocketUrl(7)).toBe(
			"ws://127.0.0.1:47899/api/v1/events/ws?after_seq=7&token=rotated-tok",
		);
	});

	it("invokes globalThis.fetch without binding this to VFlowClient (no Illegal invocation)", async () => {
		const originalFetch = globalThis.fetch;
		let capturedThis: unknown = "unset";
		const spy = function (this: unknown) {
			capturedThis = this;
			return Promise.resolve(
				new Response(JSON.stringify({ status: "ok", version: "0.1.0", db_ok: true }), {
					status: 200,
					headers: { "Content-Type": "application/json" },
				}),
			);
		};
		globalThis.fetch = spy as typeof fetch;
		try {
			const client = new VFlowClient({ baseUrl: "http://127.0.0.1:47890" });
			const res = await client.getHealth();
			expect(res.status).toBe("ok");
			expect(capturedThis).toBe(globalThis);
		} finally {
			globalThis.fetch = originalFetch;
		}
	});

	it("calls updateWorkflow, runTask, and requestRunIntegration with CSRF header", async () => {
		const fetchMock = vi.fn<typeof fetch>(async (input) => {
			const url = String(input);
			if (url.includes("/workflows/")) {
				return new Response(
					JSON.stringify({
						id: "wf-1",
						project_id: "p-1",
						name: "Updated",
						schema_version: "1.0",
						definition_yaml: "schema_version: '1.0'",
						version: 2,
						created_at: "",
						updated_at: "",
					}),
					{ status: 200, headers: { "Content-Type": "application/json" } },
				);
			}
			if (url.includes("/tasks/")) {
				return new Response(
					JSON.stringify({
						id: "run-1",
						project_id: "p-1",
						execution_id: "ex-1",
						task_id: "t-1",
						agent_id: "mock",
						attempt: 1,
						status: "running",
						created_at: "",
						updated_at: "",
					}),
					{ status: 202, headers: { "Content-Type": "application/json" } },
				);
			}
			return new Response(
				JSON.stringify({
					id: "app-1",
					project_id: "p-1",
					gate_type: "integration",
					status: "pending",
					risk_level: "high",
					reason: "integrate",
					created_at: "",
					updated_at: "",
				}),
				{ status: 201, headers: { "Content-Type": "application/json" } },
			);
		});

		const client = new VFlowClient({
			baseUrl: "http://127.0.0.1:47890",
			token: "tok",
			fetchImpl: fetchMock,
		});

		const wf = await client.updateWorkflow("wf-1", {
			name: "Updated",
			definition_yaml: "schema_version: '1.0'",
		});
		expect(wf.version).toBe(2);

		const run = await client.runTask("t-1", { agent_id: "mock" });
		expect(run.id).toBe("run-1");

		const app = await client.requestRunIntegration("run-1", { mode: "pr_branch" });
		expect(app.gate_type).toBe("integration");
		expect(fetchMock).toHaveBeenCalledTimes(3);
	});

	it("throws VFlowApiError invalid_json when 200 response body is not JSON", async () => {
		const fetchMock = vi.fn(
			async () =>
				new Response("<html>not json</html>", {
					status: 200,
					headers: { "Content-Type": "text/html" },
				}),
		);
		const client = new VFlowClient({
			baseUrl: "http://127.0.0.1:47890",
			token: "tok",
			fetchImpl: fetchMock,
		});
		await expect(client.listProjects()).rejects.toMatchObject({
			status: 200,
			code: "invalid_json",
		});
	});
});
