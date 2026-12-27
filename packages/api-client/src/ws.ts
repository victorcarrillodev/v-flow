import type { DomainEvent } from "./index.js";

export type EventStreamState = "connecting" | "open" | "closed";

export interface EventStreamOptions {
	urlForAfterSeq: (afterSeq: number) => string;
	onEvent: (event: DomainEvent) => void;
	onStateChange?: (state: EventStreamState) => void;
	initialSeq?: number;
	maxReconnectDelayMs?: number;
}

export class EventStreamClient {
	private lastSeq: number;
	private closed = false;
	private socket: WebSocket | null = null;
	private timer: ReturnType<typeof setTimeout> | null = null;
	private retryCount = 0;

	constructor(private readonly options: EventStreamOptions) {
		this.lastSeq = options.initialSeq ?? 0;
	}

	start(): void {
		this.closed = false;
		this.connect();
	}

	stop(): void {
		this.closed = true;
		if (this.timer) {
			clearTimeout(this.timer);
			this.timer = null;
		}
		this.cleanupSocket();
		this.options.onStateChange?.("closed");
	}

	reconnectNow(): void {
		this.closed = false;
		this.retryCount = 0;
		if (this.timer) {
			clearTimeout(this.timer);
			this.timer = null;
		}
		this.cleanupSocket();
		this.connect();
	}

	getLastSeq(): number {
		return this.lastSeq;
	}

	private cleanupSocket(): void {
		const prev = this.socket;
		if (!prev) return;
		this.socket = null;
		prev.onopen = null;
		prev.onmessage = null;
		prev.onclose = null;
		prev.onerror = null;
		prev.close();
	}

	private connect(): void {
		if (this.closed) return;
		this.cleanupSocket();
		this.options.onStateChange?.("connecting");
		let ws: WebSocket;
		try {
			ws = new WebSocket(this.options.urlForAfterSeq(this.lastSeq));
		} catch {
			this.options.onStateChange?.("closed");
			if (!this.closed) this.scheduleReconnect();
			return;
		}
		this.socket = ws;

		ws.onopen = () => {
			if (this.socket !== ws) return;
			this.retryCount = 0;
			this.options.onStateChange?.("open");
		};
		ws.onmessage = (msg: MessageEvent<unknown>) => {
			if (this.socket !== ws || typeof msg.data !== "string") return;
			let parsed: DomainEvent;
			try {
				parsed = JSON.parse(msg.data) as DomainEvent;
			} catch {
				// Ignore malformed JSON payloads safely.
				return;
			}
			if (typeof parsed.seq === "number" && parsed.seq > this.lastSeq) {
				this.lastSeq = parsed.seq;
				this.options.onEvent(parsed);
			}
		};
		ws.onclose = () => {
			if (this.socket !== ws) return;
			this.socket = null;
			this.options.onStateChange?.("closed");
			if (!this.closed) this.scheduleReconnect();
		};
		ws.onerror = () => {
			if (this.socket !== ws) return;
			ws.close();
		};
	}

	private scheduleReconnect(): void {
		if (this.timer) {
			clearTimeout(this.timer);
			this.timer = null;
		}
		const maxDelay = this.options.maxReconnectDelayMs ?? 15_000;
		const delay = Math.min(500 * 2 ** this.retryCount, maxDelay);
		this.retryCount++;
		this.timer = setTimeout(() => {
			this.timer = null;
			this.connect();
		}, delay);
	}
}
