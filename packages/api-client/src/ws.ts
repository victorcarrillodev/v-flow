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
		if (this.socket) {
			this.socket.close();
			this.socket = null;
		}
		this.options.onStateChange?.("closed");
	}

	reconnectNow(): void {
		this.closed = false;
		this.retryCount = 0;
		if (this.timer) {
			clearTimeout(this.timer);
			this.timer = null;
		}
		if (this.socket) {
			const prev = this.socket;
			this.socket = null;
			prev.onclose = null;
			prev.onerror = null;
			prev.close();
		}
		this.connect();
	}

	getLastSeq(): number {
		return this.lastSeq;
	}

	private connect(): void {
		if (this.closed) return;
		this.options.onStateChange?.("connecting");
		const ws = new WebSocket(this.options.urlForAfterSeq(this.lastSeq));
		this.socket = ws;

		ws.onopen = () => {
			this.retryCount = 0;
			this.options.onStateChange?.("open");
		};
		ws.onmessage = (msg: MessageEvent<unknown>) => {
			if (typeof msg.data !== "string") return;
			try {
				const parsed = JSON.parse(msg.data) as DomainEvent;
				if (typeof parsed.seq === "number" && parsed.seq > this.lastSeq) {
					this.lastSeq = parsed.seq;
					this.options.onEvent(parsed);
				}
			} catch {
				// Ignore malformed event payloads safely.
			}
		};
		ws.onclose = () => {
			this.options.onStateChange?.("closed");
			if (!this.closed) this.scheduleReconnect();
		};
		ws.onerror = () => {
			ws.close();
		};
	}

	private scheduleReconnect(): void {
		const maxDelay = this.options.maxReconnectDelayMs ?? 15_000;
		const delay = Math.min(500 * 2 ** this.retryCount, maxDelay);
		this.retryCount++;
		this.timer = setTimeout(() => this.connect(), delay);
	}
}
