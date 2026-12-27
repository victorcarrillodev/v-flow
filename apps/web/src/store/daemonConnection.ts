import type { VFlowClient } from "@vflow/api-client";

export interface DaemonConnection {
	base_url: string;
	token: string;
}

export interface TauriGlobal {
	core?: {
		invoke?: <T>(cmd: string, args?: Record<string, unknown>) => Promise<T>;
	};
}

function getTauriGlobal(): TauriGlobal | undefined {
	if (typeof window === "undefined") {
		return undefined;
	}
	return (window as Window & { __TAURI__?: TauriGlobal }).__TAURI__;
}

export function isTauriRuntime(): boolean {
	return typeof getTauriGlobal()?.core?.invoke === "function";
}

export async function invokeTauri<T>(
	cmd: string,
	args?: Record<string, unknown>,
	tauriOverride?: TauriGlobal,
): Promise<T | undefined> {
	const invoke = (tauriOverride ?? getTauriGlobal())?.core?.invoke;
	if (typeof invoke !== "function") {
		return undefined;
	}
	return invoke<T>(cmd, args);
}

/**
 * Configures the shared API client when running inside Tauri Desktop by
 * requesting the local loopback daemon URL and bearer token from the native shell.
 * Returns true if the client was configured, or false when outside Tauri or on failure.
 */
export async function bootstrapDaemonConnection(
	client: VFlowClient,
	tauriOverride?: TauriGlobal,
): Promise<boolean> {
	try {
		const conn = await invokeTauri<DaemonConnection>(
			"get_daemon_connection",
			undefined,
			tauriOverride,
		);
		if (
			typeof conn?.base_url !== "string" ||
			typeof conn?.token !== "string" ||
			conn.base_url.trim().length === 0 ||
			conn.token.trim().length === 0
		) {
			return false;
		}
		client.configure({
			baseUrl: conn.base_url.trim(),
			token: conn.token.trim(),
		});
		return true;
	} catch {
		return false;
	}
}
