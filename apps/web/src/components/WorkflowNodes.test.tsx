// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { NODE_CATALOG, type RFNodeData } from "@vflow/workflow-schema";
import {
	type EdgeProps,
	type Node,
	type NodeProps,
	Position,
	ReactFlowProvider,
} from "@xyflow/react";
import { describe, expect, it } from "vitest";
import { VFlowEdge } from "./WorkflowCanvas.js";
import { VFlowNodeCard, WorkflowNodeVisual } from "./WorkflowNodes.js";

function makeNodeProps(nodeType: (typeof NODE_CATALOG)[number]["type"], label: string) {
	return {
		id: `n-${nodeType}`,
		type: "vflow",
		data: { nodeType, label, config: {} },
		selected: false,
		isConnectable: true,
		zIndex: 0,
		positionAbsoluteX: 0,
		positionAbsoluteY: 0,
		dragging: false,
		deletable: true,
		selectable: true,
		draggable: true,
	} as unknown as NodeProps<Node<RFNodeData>>;
}

describe("Workflow Designer differentiated nodes & thick edges", () => {
	it("renders all 10 NODE_CATALOG types with 10 distinct data-node-shape archetypes", () => {
		const shapes = new Set<string>();
		for (const entry of NODE_CATALOG) {
			const { container } = render(
				<WorkflowNodeVisual
					nodeType={entry.type}
					label={entry.label}
					config={entry.defaultConfig}
				/>,
			);
			const el = container.querySelector(`[data-node-type="${entry.type}"]`);
			expect(el).toBeTruthy();
			const shape = el?.getAttribute("data-node-shape");
			expect(shape).toBeTruthy();
			if (shape) shapes.add(shape);
		}
		expect(shapes.size).toBe(10);
	});

	it("renders topology-aware handles for trigger, end, and intermediate nodes", () => {
		const { container: triggerC } = render(
			<ReactFlowProvider>
				<VFlowNodeCard {...makeNodeProps("trigger", "Start")} />
			</ReactFlowProvider>,
		);
		expect(triggerC.querySelectorAll(".react-flow__handle-right")).toHaveLength(1);
		expect(triggerC.querySelectorAll(".react-flow__handle-left")).toHaveLength(0);

		const { container: endC } = render(
			<ReactFlowProvider>
				<VFlowNodeCard {...makeNodeProps("end", "Done")} />
			</ReactFlowProvider>,
		);
		expect(endC.querySelectorAll(".react-flow__handle-left")).toHaveLength(1);
		expect(endC.querySelectorAll(".react-flow__handle-right")).toHaveLength(0);

		for (const midType of ["agent", "condition", "approval"] as const) {
			const { container } = render(
				<ReactFlowProvider>
					<VFlowNodeCard {...makeNodeProps(midType, midType)} />
				</ReactFlowProvider>,
			);
			expect(container.querySelectorAll(".react-flow__handle-left")).toHaveLength(1);
			expect(container.querySelectorAll(".react-flow__handle-right")).toHaveLength(1);
		}
	});

	it("renders VFlowEdge with origin dot, directional gradient, thick stroke, and arrowhead", () => {
		const baseProps = {
			id: "e1",
			source: "n1",
			target: "n2",
			sourceX: 0,
			sourceY: 40,
			targetX: 200,
			targetY: 80,
			sourcePosition: Position.Right,
			targetPosition: Position.Left,
			selected: false,
		} as unknown as EdgeProps;

		const { container, rerender } = render(
			<ReactFlowProvider>
				<svg aria-label="edge-test">
					<VFlowEdge {...baseProps} />
				</svg>
			</ReactFlowProvider>,
		);

		const edgePath = container.querySelector(".react-flow__edge-path") as SVGPathElement | null;
		expect(edgePath).toBeTruthy();
		expect(Number.parseFloat(edgePath?.style.strokeWidth || "0")).toBeGreaterThanOrEqual(3.5);
		expect(edgePath?.style.stroke).toContain("vf-grad-");
		expect(container.querySelector("linearGradient")).toBeTruthy();
		expect(container.querySelector("marker circle")).toBeTruthy();
		expect(container.querySelector("marker path")).toBeTruthy();
		expect(container.querySelector("path.vf-edge-flow-dash")).toBeTruthy();

		rerender(
			<ReactFlowProvider>
				<svg aria-label="edge-test">
					<VFlowEdge {...baseProps} label="passed" selected />
				</svg>
			</ReactFlowProvider>,
		);
		const selectedPath = container.querySelector(".react-flow__edge-path") as SVGPathElement | null;
		expect(Number.parseFloat(selectedPath?.style.strokeWidth || "0")).toBe(4.5);
		expect(container.querySelector("path.vf-edge-flow-dash")).toBeTruthy();
	});
});
