import type { Agent } from "@vflow/api-client";
import {
	ActionButton,
	FieldLabel,
	getWorkflowNodeTone,
	IconWell,
	Panel,
	SelectInput,
	StatusBadge,
	TextArea,
	TextInput,
	TONE_VARS,
	t,
	WorkflowNodeIcon,
} from "@vflow/ui";
import {
	NODE_CATALOG,
	type NodeCatalogEntry,
	type RFEdge,
	type RFNodeData,
	type WorkflowSchema,
} from "@vflow/workflow-schema";
import { Handle, type Node, type NodeProps, Position } from "@xyflow/react";
import { Code2, GitCommitHorizontal, GripVertical, Layers, Settings2, Trash2 } from "lucide-react";
import type { DragEvent } from "react";

const DEFAULT_ORDER: Array<NodeCatalogEntry["type"]> = [
	"trigger",
	"capability_resolver",
	"task",
	"agent",
	"git_operation",
	"verification",
	"condition",
	"parallel_merge",
	"approval",
	"end",
];

export const DEFAULT_WORKFLOW: WorkflowSchema = {
	schema_version: "1.0",
	name: "MVP 10-Node Workflow",
	nodes: DEFAULT_ORDER.map((nodeType, i) => {
		const entry = NODE_CATALOG.find((c) => c.type === nodeType) ?? NODE_CATALOG[i];
		return {
			id: `n${i + 1}`,
			type: entry?.type ?? nodeType,
			label: entry?.label ?? nodeType,
			config: { ...(entry?.defaultConfig ?? {}) },
		};
	}),
	edges: DEFAULT_ORDER.slice(0, -1).map((_, i) => ({
		id: `e${i + 1}`,
		source: `n${i + 1}`,
		target: `n${i + 2}`,
	})),
};

export function WorkflowNodePalette({
	locale,
	onDragStart,
	onAddNode,
}: {
	locale: "en" | "es";
	onDragStart: (e: DragEvent, entry: NodeCatalogEntry) => void;
	onAddNode: (entry: NodeCatalogEntry) => void;
}) {
	return (
		<Panel title={t(locale, "palette_10_nodes")} icon={<Layers size={13} />} tone="accent">
			<div className="grid grid-cols-2 gap-1.5 md:grid-cols-1">
				{NODE_CATALOG.map((entry) => {
					const tone = getWorkflowNodeTone(entry.type);
					const v = TONE_VARS[tone];
					return (
						<button
							key={entry.type}
							type="button"
							draggable
							onDragStart={(e) => onDragStart(e, entry)}
							onClick={() => onAddNode(entry)}
							className="vf-card vf-card-interactive flex cursor-grab items-center gap-2 px-2 py-1.5 text-left text-xs active:cursor-grabbing"
							style={{ borderLeft: `2.5px solid ${v.solid}` }}
						>
							<IconWell tone={tone} size="xs">
								<WorkflowNodeIcon type={entry.type} size={11} />
							</IconWell>
							<div className="min-w-0 flex-1">
								<div className="truncate font-medium">{entry.label}</div>
								<div
									className="vf-mono truncate text-[10px]"
									style={{ color: "var(--vf-text-muted)" }}
								>
									{entry.type}
								</div>
							</div>
							<GripVertical
								size={11}
								aria-hidden="true"
								className="hidden shrink-0 opacity-45 md:inline"
							/>
						</button>
					);
				})}
			</div>
		</Panel>
	);
}

export function VFlowNodeCard({ data, selected }: NodeProps<Node<RFNodeData>>) {
	const tone = getWorkflowNodeTone(data.nodeType);
	const v = TONE_VARS[tone];
	const configEntries = Object.entries(data.config ?? {}).slice(0, 2);

	return (
		<div
			className="relative min-w-48 overflow-hidden rounded-md px-3 py-2.5"
			style={{
				background: "var(--vf-surface-elevated)",
				border: `1.5px solid ${selected ? "var(--vf-accent)" : v.border}`,
				boxShadow: selected
					? `0 0 0 3px var(--vf-accent-glow), var(--vf-shadow-md)`
					: "var(--vf-shadow-sm)",
				color: "var(--vf-text)",
			}}
		>
			<span
				aria-hidden="true"
				className="absolute inset-y-0 left-0 w-[3px]"
				style={{ background: v.solid }}
			/>
			<Handle type="target" position={Position.Left} />
			<div className="flex items-center gap-2 pl-1">
				<IconWell tone={tone} size="sm">
					<WorkflowNodeIcon type={data.nodeType} size={13} />
				</IconWell>
				<div className="min-w-0 flex-1">
					<div className="vf-mono text-[10px] font-semibold uppercase" style={{ color: v.fg }}>
						{data.nodeType}
					</div>
					<div className="truncate text-xs font-semibold">{data.label}</div>
				</div>
			</div>
			{configEntries.length > 0 && (
				<div className="mt-2 flex flex-wrap gap-1 pl-1">
					{configEntries.map(([k, val]) => (
						<span
							key={k}
							className="vf-mono max-w-40 truncate rounded px-1.5 py-0.5 text-[10px]"
							style={{
								background: "var(--vf-surface-sunken)",
								border: "1px solid var(--vf-border-subtle)",
								color: "var(--vf-text-muted)",
							}}
						>
							{k}: {val}
						</span>
					))}
				</div>
			)}
			{data.runStatus && (
				<div className="mt-2 pl-1">
					<StatusBadge status={data.runStatus} />
				</div>
			)}
			<Handle type="source" position={Position.Right} />
		</div>
	);
}

interface WorkflowInspectorProps {
	locale: "en" | "es";
	agents?: Agent[];
	selectedNode?: Node<RFNodeData>;
	selectedEdge?: RFEdge;
	onUpdateEdgeCondition: (edgeId: string, condition: string | undefined) => void;
	onDeleteEdge: (edgeId: string) => void;
	onUpdateNodeLabel: (nodeId: string, label: string) => void;
	onUpdateNodeConfig: (nodeId: string, key: string, value: string) => void;
	onDeleteNode: (nodeId: string) => void;
}

export function WorkflowInspector({
	locale,
	agents = [],
	selectedNode,
	selectedEdge,
	onUpdateEdgeCondition,
	onDeleteEdge,
	onUpdateNodeLabel,
	onUpdateNodeConfig,
	onDeleteNode,
}: WorkflowInspectorProps) {
	const nodeTone = selectedNode ? getWorkflowNodeTone(selectedNode.data.nodeType) : "neutral";
	return (
		<Panel
			title={t(locale, "inspector")}
			icon={
				selectedNode ? (
					<WorkflowNodeIcon type={selectedNode.data.nodeType} size={13} />
				) : (
					<Settings2 size={13} />
				)
			}
			tone={nodeTone}
		>
			{selectedEdge ? (
				<div className="flex flex-col gap-2.5 text-xs">
					<div
						className="vf-mono flex items-center gap-1.5 rounded px-2 py-1.5 text-[11px]"
						style={{
							background: "var(--vf-surface-elevated)",
							border: "1px solid var(--vf-border-subtle)",
							color: "var(--vf-text-secondary)",
						}}
					>
						<GitCommitHorizontal size={12} aria-hidden="true" />
						<span>
							{selectedEdge.source} → {selectedEdge.target}
						</span>
					</div>
					<div className="flex flex-col gap-1">
						<FieldLabel htmlFor="edge-cond">{t(locale, "edge_condition")}</FieldLabel>
						<TextInput
							id="edge-cond"
							value={selectedEdge.label ?? ""}
							placeholder="true | false"
							className="vf-mono"
							onChange={(e) => onUpdateEdgeCondition(selectedEdge.id, e.target.value || undefined)}
						/>
					</div>
					<ActionButton
						size="sm"
						variant="danger"
						icon={<Trash2 size={12} aria-hidden="true" />}
						onClick={() => onDeleteEdge(selectedEdge.id)}
					>
						{t(locale, "delete_edge")}
					</ActionButton>
				</div>
			) : !selectedNode ? (
				<p className="text-xs leading-relaxed" style={{ color: "var(--vf-text-muted)" }}>
					Select a node or edge to inspect properties.
				</p>
			) : (
				<div className="flex flex-col gap-2.5 text-xs">
					<div
						className="vf-mono rounded px-2 py-1.5 text-[11px]"
						style={{
							background: "var(--vf-surface-elevated)",
							border: "1px solid var(--vf-border-subtle)",
							color: "var(--vf-text-muted)",
						}}
					>
						{selectedNode.id} ({selectedNode.data.nodeType})
					</div>
					<div className="flex flex-col gap-1">
						<FieldLabel htmlFor="node-label">Label</FieldLabel>
						<TextInput
							id="node-label"
							value={selectedNode.data.label}
							onChange={(e) => onUpdateNodeLabel(selectedNode.id, e.target.value)}
						/>
					</div>
					{Object.entries(selectedNode.data.config).map(([k, v]) => (
						<div key={k} className="flex flex-col gap-1">
							<FieldLabel htmlFor={`node-cfg-${k}`}>{k}</FieldLabel>
							{selectedNode.data.nodeType === "agent" && k === "agent_id" && agents.length > 0 ? (
								<SelectInput
									id={`node-cfg-${k}`}
									value={v}
									className="vf-mono"
									onChange={(e) => onUpdateNodeConfig(selectedNode.id, k, e.target.value)}
								>
									{agents.map((ag) => (
										<option key={ag.id} value={ag.id}>
											{ag.id} ({ag.name})
										</option>
									))}
								</SelectInput>
							) : selectedNode.data.nodeType === "git_operation" && k === "operation" ? (
								<SelectInput
									id={`node-cfg-${k}`}
									value={v}
									className="vf-mono"
									onChange={(e) => onUpdateNodeConfig(selectedNode.id, k, e.target.value)}
								>
									<option value="create_worktree">create_worktree</option>
									<option value="capture_diff">capture_diff</option>
									<option value="integrate">integrate</option>
								</SelectInput>
							) : (
								<TextInput
									id={`node-cfg-${k}`}
									value={v}
									className="vf-mono"
									onChange={(e) => onUpdateNodeConfig(selectedNode.id, k, e.target.value)}
								/>
							)}
						</div>
					))}
					<ActionButton
						size="sm"
						variant="danger"
						icon={<Trash2 size={12} aria-hidden="true" />}
						onClick={() => onDeleteNode(selectedNode.id)}
					>
						{t(locale, "delete_node")}
					</ActionButton>
				</div>
			)}
		</Panel>
	);
}

export function WorkflowYamlPanel({
	locale,
	yamlText,
	onYamlChange,
	onApply,
}: {
	locale: "en" | "es";
	yamlText: string;
	onYamlChange: (val: string) => void;
	onApply: () => void;
}) {
	return (
		<Panel
			title="Workflow YAML (UI-Agnostic Core Schema)"
			icon={<Code2 size={14} />}
			tone="accent"
			actions={
				<ActionButton size="sm" variant="primary" onClick={onApply}>
					{t(locale, "apply_yaml")}
				</ActionButton>
			}
		>
			<TextArea
				aria-label="Workflow YAML editor"
				value={yamlText}
				onChange={(e) => onYamlChange(e.target.value)}
				rows={12}
				className="vf-mono w-full"
			/>
		</Panel>
	);
}
