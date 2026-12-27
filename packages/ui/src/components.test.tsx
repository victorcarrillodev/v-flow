// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
	ActionButton,
	AnsiLogConsole,
	CapabilityCategoryIcon,
	CommandPalette,
	DiffViewer,
	IconWell,
	Kbd,
	ModalDialog,
	PageHeader,
	SelectInput,
	SimpleTooltip,
	StatCard,
	StatusBadge,
	TooltipProvider,
	t,
	useToastStore,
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
		const highlightedCard = container.querySelector(
			".vf-stat-card[data-highlighted='true']",
		) as HTMLElement | null;
		expect(highlightedCard).toBeTruthy();
		expect(highlightedCard?.style.boxShadow).toContain("inset 0 6px 0 0");
		expect(highlightedCard?.style.borderTopColor).toBeTruthy();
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

	it("opens SimpleTooltip when wrapping ActionButton", async () => {
		render(
			<TooltipProvider>
				<SimpleTooltip label="Tooltip text">
					<ActionButton>Trigger</ActionButton>
				</SimpleTooltip>
			</TooltipProvider>,
		);
		const btn = screen.getByRole("button", { name: "Trigger" });
		expect(btn.getAttribute("data-state")).toBe("closed");
		fireEvent.focus(btn);
		expect(await screen.findByRole("tooltip")).toBeTruthy();
		expect(btn.getAttribute("data-state")).toBe("instant-open");
	});

	it("renders StatCard as div without onClick and button with onClick", () => {
		const onClick = vi.fn();
		const { container, rerender } = render(<StatCard label="Static" value={4} />);
		expect(container.querySelector("div.vf-stat-card")).toBeTruthy();
		expect(container.querySelector("button.vf-stat-card")).toBeNull();

		rerender(<StatCard label="Clickable" value={7} onClick={onClick} />);
		const btn = container.querySelector("button.vf-stat-card");
		expect(btn).toBeTruthy();
		if (btn) fireEvent.click(btn);
		expect(onClick).toHaveBeenCalledTimes(1);
	});

	it("handles deleted file meta lines and resets stale selectedFile in DiffViewer", () => {
		const patch = [
			"diff --git a/old.ts b/old.ts",
			"deleted file mode 100644",
			"--- a/old.ts",
			"+++ /dev/null",
			"@@ -1 +0,0 @@",
			"-const gone = true;",
			"\\ No newline at end of file",
		].join("\n");
		const { rerender } = render(
			<DiffViewer
				patch={patch}
				files={[{ path: "old.ts", status: "deleted", additions: 0, deletions: 1 }]}
			/>,
		);
		fireEvent.click(screen.getByText("old.ts"));
		expect(screen.getByText(/1 file\(s\) changed — old\.ts/)).toBeTruthy();

		rerender(
			<DiffViewer
				patch={patch}
				files={[{ path: "new.ts", status: "added", additions: 1, deletions: 0 }]}
			/>,
		);
		expect(screen.queryByText(/— old\.ts/)).toBeNull();
	});

	it("dismisses toasts immediately via useToastStore", () => {
		useToastStore.setState({ items: [] });
		useToastStore.getState().push("Saved", "success");
		const items = useToastStore.getState().items;
		expect(items).toHaveLength(1);
		if (items[0]) {
			useToastStore.getState().dismiss(items[0].id);
		}
		expect(useToastStore.getState().items).toHaveLength(0);
	});

	it("applies pr-8 chevron clearance on SelectInput and scroll bounds on ModalDialog", () => {
		const { container } = render(
			<>
				<SelectInput aria-label="Choose" defaultValue="a">
					<option value="a">Option A</option>
				</SelectInput>
				<ModalDialog open={true} onOpenChange={() => {}} title="Scrollable Modal">
					<div>Body</div>
				</ModalDialog>
			</>,
		);
		const select = container.querySelector("select");
		expect(select?.className).toContain("pr-8");
		const dialog = screen.getByRole("dialog");
		expect(dialog.className).toContain("max-h-[calc(100vh-2rem)]");
	});
});
