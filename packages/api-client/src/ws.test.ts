import { afterEach, describe, expect, it, vi } from "vitest";
import type { DomainEvent } from "./index.js";
import { EventStreamClient } from "./ws.js";

class FakeWebSocket {
	static instances: FakeWebSocket[] = [];
	onopen: (() => void) | null = null;
	onmessage: ((ev: MessageEvent<unknown>) => void) | null = null;
	onclose: (() => void) | null = null;
	onerror: (() => void) | null = null;
	readonly url: string;
	closed = false;

	constructor(url: string) {
		this.url = url;
		FakeWebSocket.instances.push(this);
	}
	close(): void {
		this.closed = true;
		this.onclose?.();
	}
}

describe("EventStreamClient", () => {
	const originalWS = globalThis.WebSocket;

	afterEach(() => {
		FakeWebSocket.instances = [];
		globalThis.WebSocket = originalWS;
		vi.useRealTimers();
	});

	it("tracks after_seq, deduplicates events, and reconnects on close", () => {
		vi.useFakeTimers();
		globalThis.WebSocket = FakeWebSocket as unknown as typeof WebSocket;

		const received: DomainEvent[] = [];
		const states: string[] = [];
		const client = new EventStreamClient({
			urlForAfterSeq: (seq) => `ws://127.0.0.1:47890/api/v1/events/ws?after_seq=${seq}`,
			onEvent: (evt) => received.push(evt),
			onStateChange: (s) => states.push(s),
		});

		client.start();
		const ws1 = FakeWebSocket.instances[0];
		expect(ws1?.url).toContain("after_seq=0");
		ws1?.onopen?.();

		ws1?.onmessage?.({
			data: JSON.stringify({ seq: 1, id: "e1", timestamp: "", actor: "sys", type: "a" }),
		} as MessageEvent<unknown>);
		// Duplicate seq should be ignored.
		ws1?.onmessage?.({
			data: JSON.stringify({ seq: 1, id: "e1-dup", timestamp: "", actor: "sys", type: "a" }),
		} as MessageEvent<unknown>);
		ws1?.onmessage?.({
			data: JSON.stringify({ seq: 3, id: "e3", timestamp: "", actor: "sys", type: "b" }),
		} as MessageEvent<unknown>);

		expect(received).toHaveLength(2);
		expect(client.getLastSeq()).toBe(3);

		// Unexpected close triggers reconnect with after_seq=3.
		ws1?.onclose?.();
		vi.advanceTimersByTime(600);
		const ws2 = FakeWebSocket.instances[1];
		expect(ws2?.url).toContain("after_seq=3");
		expect(states).toContain("open");

		// reconnectNow() opens a fresh socket immediately without waiting for backoff.
		client.reconnectNow();
		const ws3 = FakeWebSocket.instances[2];
		expect(ws3?.url).toContain("after_seq=3");

		// Stale socket callbacks must be ignored after reconnectNow().
		ws2?.onmessage?.({
			data: JSON.stringify({ seq: 99, id: "stale", timestamp: "", actor: "sys", type: "stale" }),
		} as MessageEvent<unknown>);
		expect(client.getLastSeq()).toBe(3);

		client.stop();
	});

	it("schedules reconnect cleanly if WebSocket constructor throws", () => {
		vi.useFakeTimers();
		let attempts = 0;
		class ThrowingOnceWS extends FakeWebSocket {
			constructor(url: string) {
				attempts++;
				if (attempts === 1) {
					throw new Error("dial refused");
				}
				super(url);
			}
		}
		globalThis.WebSocket = ThrowingOnceWS as unknown as typeof WebSocket;

		const states: string[] = [];
		const client = new EventStreamClient({
			urlForAfterSeq: (seq) => `ws://127.0.0.1:47890/api/v1/events/ws?after_seq=${seq}`,
			onEvent: () => {},
			onStateChange: (s) => states.push(s),
		});

		client.start();
		expect(states).toContain("closed");
		vi.advanceTimersByTime(600);
		expect(FakeWebSocket.instances).toHaveLength(1);
		client.stop();
	});
});
