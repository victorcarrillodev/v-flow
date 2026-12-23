import { describe, expect, it, vi } from "vitest";
import { VFlowClient } from "../../../../packages/api-client/src/index.js";
import { bootstrapDaemonConnection, type TauriGlobal } from "./daemonConnection.js";

describe("bootstrapDaemonConnection", () => {
	it("configures VFlowClient when Tauri invoke returns daemon connection", async () => {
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
		const invokeSpy = vi.fn<(cmd: string) => Promise<unknown>>(async () => ({
			base_url: "http://127.0.0.1:47890",
			token: "desktop-dev-token",
		}));
		const tauri: TauriGlobal = {
			core: {
				invoke: async <T>(cmd: string): Promise<T> => (await invokeSpy(cmd)) as T,
			},
		};

		const configured = await bootstrapDaemonConnection(client, tauri);
		expect(configured).toBe(true);
		expect(invokeSpy).toHaveBeenCalledWith("get_daemon_connection");

		await client.getHealth();
		const call = fetchMock.mock.calls[0];
		expect(call?.[0]).toBe("http://127.0.0.1:47890/api/v1/health");
		const headers = call?.[1]?.headers as Record<string, string> | undefined;
		expect(headers?.Authorization).toBe("Bearer desktop-dev-token");
	});

	it("returns false and leaves client unchanged outside Tauri", async () => {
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

		const configured = await bootstrapDaemonConnection(client, {});
		expect(configured).toBe(false);

		await client.getHealth();
		const call = fetchMock.mock.calls[0];
		expect(call?.[0]).toBe("http://127.0.0.1:5173/api/v1/health");
		const headers = call?.[1]?.headers as Record<string, string> | undefined;
		expect(headers?.Authorization).toBeUndefined();
	});

	it("returns false gracefully when Tauri invoke rejects", async () => {
		const client = new VFlowClient({ baseUrl: "http://127.0.0.1:5173" });
		const tauri: TauriGlobal = {
			core: {
				invoke: async () => {
					throw new Error("auth.token missing");
				},
			},
		};

		const configured = await bootstrapDaemonConnection(client, tauri);
		expect(configured).toBe(false);
	});
});
