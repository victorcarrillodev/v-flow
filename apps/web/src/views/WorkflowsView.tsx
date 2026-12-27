import { ActionButton, IconWell, SelectInput, StatusBadge, TextInput, t } from "@vflow/ui";
import type { NodeCatalogEntry } from "@vflow/workflow-schema";
import {
	BadgeCheck,
	Code2,
	FilePlus2,
	GitBranch,
	LayoutGrid,
	PanelLeft,
	PanelRight,
	Play,
	Save,
} from "lucide-react";
import { type DragEvent, useEffect, useState } from "react";
import {
	WorkflowCanvas,
	WorkflowInspector,
	WorkflowNodePalette,
	WorkflowYamlPanel,
} from "../components/WorkflowPanels.js";
import { useAppStore } from "../store/appStore.js";
import { useWorkflowEditor } from "./useWorkflowEditor.js";

export function WorkflowsView() {
	const { locale, theme } = useAppStore();
	const ed = useWorkflowEditor();
	const [showPalette, setShowPalette] = useState(true);
	const [inspectorPinned, setInspectorPinned] = useState(false);
	const [layoutBump, setLayoutBump] = useState(0);

	const onDragStartPalette = (e: DragEvent, entry: NodeCatalogEntry) => {
		e.dataTransfer.setData("application/vflow-node-type", entry.type);
		e.dataTransfer.effectAllowed = "move";
	};

	const selectedNode = ed.nodes.find((n) => n.id === ed.selectedNodeId);
	const selectedEdge = ed.edges.find((e) => e.id === ed.selectedEdgeId);
	const inspectorVisible = inspectorPinned || Boolean(selectedNode || selectedEdge);

	useEffect(() => {
		setLayoutBump((b) => b + 1);
	}, [inspectorVisible]);

	const gridColumnsClass =
		showPalette && inspectorVisible
			? "md:grid-cols-[204px_1fr_252px] xl:grid-cols-[216px_1fr_268px]"
			: showPalette
				? "md:grid-cols-[204px_1fr] xl:grid-cols-[216px_1fr]"
				: inspectorVisible
					? "md:grid-cols-[1fr_252px] xl:grid-cols-[1fr_268px]"
					: "grid-cols-1";

	return (
		<div className="flex h-full min-h-0 flex-1 flex-col gap-2.5">
			<header className="flex shrink-0 flex-wrap items-center justify-between gap-2">
				<div className="flex min-w-0 flex-wrap items-center gap-2">
					<div className="flex items-center gap-2">
						<IconWell tone="verifying" size="sm">
							<GitBranch size={15} />
						</IconWell>
						<h1 className="text-base font-bold tracking-tight whitespace-nowrap">
							{t(locale, "nav_workflows")}
						</h1>
					</div>
					<TextInput
						aria-label="Workflow name"
						value={ed.wfName}
						onChange={(e) => {
							ed.setWfName(e.target.value);
							ed.syncYAMLFromGraph(ed.nodes, ed.edges, e.target.value);
						}}
						className="w-44 font-medium sm:w-48"
						inputClassName="py-1 text-sm"
					/>
					<SelectInput
						aria-label={t(locale, "saved_workflows")}
						value={ed.savedId}
						onChange={(e) => ed.loadSavedWorkflow(e.target.value)}
						className="vf-mono max-w-44 py-1 text-sm"
					>
						<option value="">{t(locale, "saved_workflows")}...</option>
						{ed.workflows.map((wf) => (
							<option key={wf.id} value={wf.id}>
								{wf.name}
							</option>
						))}
					</SelectInput>
					{ed.dirty && <StatusBadge status="partial" label={t(locale, "unsaved_changes")} />}
					{ed.feedback && (
						<div
							role="status"
							aria-live="polite"
							className="vf-mono max-w-xs truncate rounded-md px-2.5 py-1 text-xs"
							style={{
								background: "var(--vf-accent-bg)",
								border: "1px solid var(--vf-accent-border)",
								color: "var(--vf-accent-fg)",
							}}
						>
							{ed.feedback}
						</div>
					)}
				</div>

				<div className="flex flex-wrap items-center gap-1.5">
					<ActionButton
						size="sm"
						variant={showPalette ? "primary" : "default"}
						aria-pressed={showPalette}
						ariaLabel={t(locale, "wf_toggle_palette")}
						title={t(locale, "wf_toggle_palette")}
						icon={<PanelLeft size={13} aria-hidden="true" />}
						onClick={() => {
							setShowPalette((v) => !v);
							setLayoutBump((b) => b + 1);
						}}
					>
						<span className="sr-only">{t(locale, "wf_toggle_palette")}</span>
					</ActionButton>
					<ActionButton
						size="sm"
						variant={inspectorVisible ? "primary" : "default"}
						aria-pressed={inspectorVisible}
						ariaLabel={t(locale, "wf_toggle_inspector")}
						title={t(locale, "wf_toggle_inspector")}
						icon={<PanelRight size={13} aria-hidden="true" />}
						onClick={() => {
							if (inspectorVisible) {
								setInspectorPinned(false);
								ed.setSelectedNodeId("");
								ed.setSelectedEdgeId("");
							} else {
								setInspectorPinned(true);
							}
							setLayoutBump((b) => b + 1);
						}}
					>
						<span className="sr-only">{t(locale, "wf_toggle_inspector")}</span>
					</ActionButton>
					<span
						aria-hidden="true"
						className="mx-0.5 h-4 w-px"
						style={{ background: "var(--vf-border)" }}
					/>
					<ActionButton
						size="sm"
						icon={<FilePlus2 size={13} aria-hidden="true" />}
						onClick={ed.resetNewWorkflow}
					>
						{t(locale, "new_workflow")}
					</ActionButton>
					<ActionButton
						size="sm"
						icon={<LayoutGrid size={13} aria-hidden="true" />}
						onClick={ed.handleAutoLayout}
					>
						{t(locale, "auto_layout")}
					</ActionButton>
					<ActionButton
						size="sm"
						variant={ed.showYAML ? "primary" : "default"}
						icon={<Code2 size={13} aria-hidden="true" />}
						onClick={() => {
							ed.setShowYAML((v) => !v);
							setLayoutBump((b) => b + 1);
						}}
					>
						YAML
					</ActionButton>
					<ActionButton
						size="sm"
						icon={<Save size={13} aria-hidden="true" />}
						loading={ed.saveMutation.isPending}
						disabled={!ed.activeProjectId}
						onClick={() => ed.saveMutation.mutate()}
					>
						{t(locale, "save")}
					</ActionButton>
					<ActionButton
						size="sm"
						icon={<BadgeCheck size={13} aria-hidden="true" />}
						loading={ed.validateMutation.isPending}
						disabled={!ed.activeProjectId}
						onClick={() => ed.validateMutation.mutate()}
					>
						{t(locale, "validate")}
					</ActionButton>
					<ActionButton
						size="sm"
						variant="primary"
						icon={<Play size={13} aria-hidden="true" />}
						loading={ed.runMutation.isPending}
						disabled={!ed.activeProjectId}
						onClick={() => ed.runMutation.mutate()}
					>
						{t(locale, "run")}
					</ActionButton>
				</div>
			</header>

			<div className={`grid min-h-0 flex-1 grid-cols-1 items-stretch gap-2.5 ${gridColumnsClass}`}>
				{showPalette && (
					<WorkflowNodePalette
						locale={locale}
						onDragStart={onDragStartPalette}
						onAddNode={(entry) => ed.addNodeAt(entry)}
					/>
				)}

				<WorkflowCanvas
					locale={locale}
					theme={theme}
					nodes={ed.renderedNodes}
					edges={ed.edges}
					onNodesChange={ed.onNodesChange}
					onEdgesChange={ed.onEdgesChange}
					onNodeDragStop={ed.onNodeDragStop}
					onDelete={ed.onDelete}
					onConnect={ed.onConnect}
					onNodeClick={(nodeId) => {
						ed.setSelectedNodeId(nodeId);
						ed.setSelectedEdgeId("");
					}}
					onEdgeClick={(edgeId) => {
						ed.setSelectedEdgeId(edgeId);
						ed.setSelectedNodeId("");
					}}
					onPaneClick={() => {
						ed.setSelectedNodeId("");
						ed.setSelectedEdgeId("");
					}}
					onDropNodeType={ed.onDropNodeType}
					onAutoLayout={ed.handleAutoLayout}
					fitViewTrigger={ed.fitViewVersion + layoutBump}
				/>

				{inspectorVisible && (
					<WorkflowInspector
						locale={locale}
						agents={ed.agents}
						nodes={ed.renderedNodes}
						edges={ed.edges}
						selectedNode={selectedNode}
						selectedEdge={selectedEdge}
						onSelectNode={(nodeId) => {
							ed.setSelectedNodeId(nodeId);
							ed.setSelectedEdgeId("");
						}}
						onSelectEdge={(edgeId) => {
							ed.setSelectedEdgeId(edgeId);
							ed.setSelectedNodeId("");
						}}
						onUpdateEdgeCondition={ed.updateEdgeCondition}
						onDeleteEdge={ed.deleteEdge}
						onUpdateNodeLabel={ed.updateNodeLabel}
						onUpdateNodeConfig={ed.updateNodeConfig}
						onDuplicateNode={ed.duplicateNode}
						onDeleteNode={ed.deleteNode}
						onClose={() => {
							setInspectorPinned(false);
							ed.setSelectedNodeId("");
							ed.setSelectedEdgeId("");
							setLayoutBump((b) => b + 1);
						}}
					/>
				)}
			</div>

			{ed.showYAML && (
				<div className="max-h-[220px] shrink-0 overflow-auto">
					<WorkflowYamlPanel
						locale={locale}
						yamlText={ed.yamlText}
						onYamlChange={ed.setYamlText}
						onApply={ed.applyYAML}
					/>
				</div>
			)}
		</div>
	);
}
