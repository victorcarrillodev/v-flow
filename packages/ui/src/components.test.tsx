// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
	AnsiLogConsole,
	CapabilityCategoryIcon,
	CommandPalette,
	DiffViewer,
	IconWell,
	Kbd,
	PageHeader,
	StatCard,
	StatusBadge,
	t,
	VFlowBrandMark,
	WorkflowNodeIcon,
} from "./index.js";

describe("@vflow/ui components", () => {
	it("renders StatusBadge with semantic icon and i18n strings", () => {
		const { container } = render(<StatusBadge status="needs_approval" />);
		expect(screen.getByText("needs_approval")).toBeTruthy();
		expect(container.querySelector("svg")).toBeTruthy();
		expect(t("en", "nav_overview")).toBe("Overview");
		expect(t("es", "nav_overview")).toBe("Resumen");
	});

	it("renders expressive layout, brand mark, and semantic icon primitives", () => {
		const { container } = render(
			<div>
				<VFlowBrandMark />
				<PageHeader
					icon={<WorkflowNodeIcon type="agent" />}
					title="Mission Control"
					subtitle="Real-time telemetry"
				/>
				<StatCard
					label="Active Tasks"
					value={12}
					hint="View tasks"
					icon={<CapabilityCategoryIcon category="mcp" />}
					tone="running"
					highlight
				/>
				<IconWell tone="verifying">
					<Kbd>Ctrl+K</Kbd>
				</IconWell>
			</div>,
		);
		expect(screen.getByText("Mission Control")).toBeTruthy();
		expect(screen.getByText("Active Tasks")).toBeTruthy();
		expect(screen.getByText("12")).toBeTruthy();
		expect(screen.getByText("Ctrl+K")).toBeTruthy();
		expect(container.querySelectorAll("svg").length).toBeGreaterThanOrEqual(3);
	});

	it("toggles DiffViewer between unified and side-by-side", () => {
		render(
			<DiffViewer
				patch={"+added line\n-removed line"}
				files={[{ path: "a.go", status: "modified", additions: 1, deletions: 1 }]}
			/>,
		);
		expect(screen.getByText("1 file(s) changed")).toBeTruthy();
		fireEvent.click(screen.getByText("Side-by-side"));
		expect(screen.getByText("+added line")).toBeTruthy();
	});

	it("strips ANSI escape sequences in AnsiLogConsole", () => {
		const red = `${String.fromCharCode(27)}[31merror line${String.fromCharCode(27)}[0m`;
		const erasePrefix = `${String.fromCharCode(27)}[2Khello`;
		render(<AnsiLogConsole lines={[red, erasePrefix]} />);
		expect(screen.getByText("error line")).toBeTruthy();
		expect(screen.getByText("hello")).toBeTruthy();
	});

	it("filters, selects, and closes CommandPalette with Escape", () => {
		const onSelect = vi.fn();
		const onClose = vi.fn();
		render(
			<CommandPalette
				open={true}
				onClose={onClose}
				items={[
					{ id: "1", label: "Go to Workflows", group: "Nav", onSelect },
					{ id: "2", label: "Toggle Theme", group: "Pref", onSelect: vi.fn() },
				]}
			/>,
		);
		const combobox = screen.getByRole("combobox");
		fireEvent.change(combobox, { target: { value: "workflow" } });
		fireEvent.click(screen.getByText("Go to Workflows"));
		expect(onSelect).toHaveBeenCalledTimes(1);
		expect(onClose).toHaveBeenCalledTimes(1);
		fireEvent.keyDown(combobox, { key: "Escape" });
		expect(onClose).toHaveBeenCalledTimes(2);
	});
});
