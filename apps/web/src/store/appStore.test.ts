import { describe, expect, it } from "vitest";
import { useAppStore } from "./appStore.js";

describe("useAppStore.pushEvent", () => {
	it("deduplicates events by id and seq", () => {
		useAppStore.setState({ liveEvents: [] });
		const { pushEvent } = useAppStore.getState();

		pushEvent({
			id: "evt-1",
			seq: 1,
			timestamp: "2026-12-25T00:00:00Z",
			actor: "sys",
			type: "run.started",
		});
		// Duplicate id
		pushEvent({
			id: "evt-1",
			seq: 2,
			timestamp: "2026-12-25T00:00:01Z",
			actor: "sys",
			type: "run.started",
		});
		// Duplicate seq
		pushEvent({
			id: "evt-2",
			seq: 1,
			timestamp: "2026-12-25T00:00:02Z",
			actor: "sys",
			type: "run.started",
		});
		// New unique event
		pushEvent({
			id: "evt-3",
			seq: 3,
			timestamp: "2026-12-25T00:00:03Z",
			actor: "sys",
			type: "run.completed",
		});

		const events = useAppStore.getState().liveEvents;
		expect(events).toHaveLength(2);
		expect(events.map((e) => e.id)).toEqual(["evt-3", "evt-1"]);
	});
});
