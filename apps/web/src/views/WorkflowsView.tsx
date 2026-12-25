import { ActionButton, PageHeader, SelectInput, StatusBadge, TextInput, t } from "@vflow/ui";
import type { NodeCatalogEntry } from "@vflow/workflow-schema";
import { Background, Controls, MiniMap, ReactFlow } from "@xyflow/react";
import { BadgeCheck, Code2, FilePlus2, GitBranch, LayoutGrid, Play, Save } from "lucide-react";
import { type DragEvent, useMemo } from "react";
import {
	VFlowNodeCard,
	WorkflowInspector,
	WorkflowNodePalette,
	WorkflowYamlPanel,
} from "../components/WorkflowPanels.js";
import { useAppStore } from "../store/appStore.js";
import { useWorkflowEditor } from "./useWorkflowEditor.js";

export function WorkflowsView() {
	const { locale, theme } = useAppStore();
	const ed = useWorkflowEditor();
	const nodeTypes = useMemo(() => ({ vflow: VFlowNodeCard }), []);

	const onDragStartPalette = (e: DragEvent, entry: NodeCatalogEntry) => {
		e.dataTransfer.setData("application/vflow-node-type", entry.type);
		e.dataTransfer.effectAllowed = "move";
	};

	const selectedNode = ed.nodes.find((n) => n.id === ed.selectedNodeId);
	const selectedEdge = ed.edges.find((e) => e.id === ed.selectedEdgeId);

	return (
		<div className="flex flex-col gap-3">
			<PageHeader
				icon={<GitBranch size={18} />}
				tone="verifying"
				title={t(locale, "nav_workflows")}
				subtitle={t(locale, "workflows_subtitle")}
				badge={
					ed.dirty ? (
						<StatusBadge status="partial" label={t(locale, "unsaved_changes")} />
					) : undefined
				}
				actions={
					<>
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
							onClick={() => ed.setShowYAML((v) => !v)}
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
					</>
				}
			/>

			<div className="flex flex-wrap items-center gap-2">
				<TextInput
					aria-label="Workflow name"
					value={ed.wfName}
					onChange={(e) => {
						ed.setWfName(e.target.value);
						ed.syncYAMLFromGraph(ed.nodes, ed.edges, e.target.value);
					}}
					className="w-52 font-medium"
				/>
				<SelectInput
					aria-label={t(locale, "saved_workflows")}
					value={ed.savedId}
					onChange={(e) => ed.loadSavedWorkflow(e.target.value)}
					className="vf-mono"
				>
					<option value="">{t(locale, "saved_workflows")}...</option>
					{ed.workflows.map((wf) => (
						<option key={wf.id} value={wf.id}>
							{wf.name}
						</option>
					))}
				</SelectInput>
				{ed.feedback && (
					<div
						role="status"
						aria-live="polite"
						className="vf-mono rounded-md px-3 py-1.5 text-sm"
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

			<div className="grid grid-cols-1 gap-3 md:grid-cols-[196px_1fr_240px]">
				<WorkflowNodePalette
					locale={locale}
					onDragStart={onDragStartPalette}
					onAddNode={(entry) => ed.addNodeAt(entry)}
				/>

				<div
					role="application"
					aria-label="Workflow canvas"
					className="h-[520px] min-h-[420px] overflow-hidden rounded-lg md:h-[calc(100vh-225px)]"
					style={{
						border: "1px solid var(--vf-border)",
						background: "var(--vf-surface-sunken)",
						boxShadow: "var(--vf-shadow-sm)",
					}}
					onDragOver={(e) => {
						e.preventDefault();
						e.dataTransfer.dropEffect = "move";
					}}
					onDrop={ed.onDropCanvas}
				>
					<ReactFlow
						className={theme}
						nodes={ed.renderedNodes}
						edges={ed.edges}
						nodeTypes={nodeTypes}
						onNodesChange={ed.onNodesChange}
						onEdgesChange={ed.onEdgesChange}
						onNodeDragStop={(_, node) => {
							const next = ed.nodes.map((n) =>
								n.id === node.id ? { ...n, position: node.position } : n,
							);
							ed.syncYAMLFromGraph(next, ed.edges);
						}}
						onNodesDelete={() => ed.setDirty(true)}
						onEdgesDelete={() => ed.setDirty(true)}
						onConnect={ed.onConnect}
						onNodeClick={(_, n) => {
							ed.setSelectedNodeId(n.id);
							ed.setSelectedEdgeId("");
						}}
						onEdgeClick={(_, edge) => {
							ed.setSelectedEdgeId(edge.id);
							ed.setSelectedNodeId("");
						}}
						fitView
					>
						<MiniMap />
						<Controls />
						<Background color="var(--vf-border-strong)" gap={20} size={1.2} />
					</ReactFlow>
				</div>

				<WorkflowInspector
					locale={locale}
					agents={ed.agents}
					selectedNode={selectedNode}
					selectedEdge={selectedEdge}
					onUpdateEdgeCondition={(edgeId, condition) => {
						const next = ed.edges.map((d) => (d.id === edgeId ? { ...d, label: condition } : d));
						ed.setEdges(next);
						ed.syncYAMLFromGraph(ed.nodes, next);
					}}
					onDeleteEdge={(edgeId) => {
						const next = ed.edges.filter((d) => d.id !== edgeId);
						ed.setEdges(next);
						ed.setSelectedEdgeId("");
						ed.syncYAMLFromGraph(ed.nodes, next);
					}}
					onUpdateNodeLabel={(nodeId, label) => {
						const next = ed.nodes.map((n) =>
							n.id === nodeId ? { ...n, data: { ...n.data, label } } : n,
						);
						ed.setNodes(next);
						ed.syncYAMLFromGraph(next, ed.edges);
					}}
					onUpdateNodeConfig={(nodeId, key, value) => {
						const next = ed.nodes.map((n) =>
							n.id === nodeId
								? { ...n, data: { ...n.data, config: { ...n.data.config, [key]: value } } }
								: n,
						);
						ed.setNodes(next);
						ed.syncYAMLFromGraph(next, ed.edges);
					}}
					onDeleteNode={(nodeId) => {
						const nextNodes = ed.nodes.filter((n) => n.id !== nodeId);
						const nextEdges = ed.edges.filter((e) => e.source !== nodeId && e.target !== nodeId);
						ed.setNodes(nextNodes);
						ed.setEdges(nextEdges);
						ed.setSelectedNodeId("");
						ed.syncYAMLFromGraph(nextNodes, nextEdges);
					}}
				/>
			</div>

			{ed.showYAML && (
				<WorkflowYamlPanel
					locale={locale}
					yamlText={ed.yamlText}
					onYamlChange={ed.setYamlText}
					onApply={ed.applyYAML}
				/>
			)}
		</div>
	);
}
