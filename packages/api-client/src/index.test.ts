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
	});
});
