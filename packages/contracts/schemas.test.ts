import Ajv2020 from "ajv/dist/2020";
import addFormats from "ajv-formats";
import { describe, expect, it } from "vitest";
import eventSchema from "./schemas/event.v1.schema.json";
import planDraftSchema from "./schemas/plan-draft.v1.schema.json";
import policySchema from "./schemas/policy.v1.schema.json";
import projectConfigSchema from "./schemas/project-config.v1.schema.json";
import workflowSchema from "./schemas/workflow.v1.schema.json";

function makeAjv(): Ajv2020 {
	const ajv = new Ajv2020({ strict: true });
	addFormats(ajv);
	return ajv;
}

describe("JSON Schemas v1", () => {
	it("validates workflow.v1.schema.json", () => {
		const validate = makeAjv().compile(workflowSchema);
		expect(
			validate({
				schema_version: "1.0",
				name: "Demo",
				nodes: [
					{ id: "n1", type: "trigger" },
					{ id: "n2", type: "agent", config: { prompt: "hi" } },
					{ id: "n3", type: "end" },
				],
				edges: [
					{ source: "n1", target: "n2" },
					{ source: "n2", target: "n3" },
				],
				layout: { n1: { x: 0, y: 0 } },
			}),
		).toBe(true);

		expect(
			validate({
				schema_version: "1.0",
				name: "Invalid",
				nodes: [{ id: "n1", type: "not_a_node" }],
				edges: [],
			}),
		).toBe(false);
	});

	it("validates event.v1.schema.json", () => {
		const validate = makeAjv().compile(eventSchema);
		expect(
			validate({
				seq: 1,
				id: "evt-1",
				timestamp: "2026-12-23T20:00:00Z",
				actor: "system",
				type: "execution.started",
				payload: { execution_id: "ex-1" },
			}),
		).toBe(true);

		expect(validate({ seq: 0, id: "e", timestamp: "bad", actor: "", type: "" })).toBe(false);
	});

	it("validates project-config.v1.schema.json", () => {
		const validate = makeAjv().compile(projectConfigSchema);
		expect(
			validate({
				schema_version: "1.0",
				stack: ["go"],
				max_concurrency: 2,
				verification: {
					commands: [{ level: "unit", name: "go-test", command: "go test ./...", required: true }],
				},
			}),
		).toBe(true);
		expect(validate({ schema_version: "2.0" })).toBe(false);
	});

	it("validates policy.v1.schema.json", () => {
		const validate = makeAjv().compile(policySchema);
		expect(
			validate({
				schema_version: "1.0",
				autonomy_mode: "supervised",
				require_approval_for: ["integration", "capability_quarantine"],
			}),
		).toBe(true);
		expect(validate({ schema_version: "1.0", autonomy_mode: "yolo" })).toBe(false);
	});

	it("validates plan-draft.v1.schema.json", () => {
		const validate = makeAjv().compile(planDraftSchema);
		expect(
			validate({
				schema_version: "1.0",
				summary: "Split work",
				tasks: [
					{ key: "t1", title: "Step 1", acceptance_criteria: ["compiles"] },
					{ key: "t2", title: "Step 2", depends_on: ["t1"] },
				],
			}),
		).toBe(true);
		expect(validate({ schema_version: "1.0", tasks: [] })).toBe(false);
	});
});
