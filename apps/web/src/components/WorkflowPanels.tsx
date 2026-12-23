import { FieldLabel, Panel, StatusBadge, TextInput, t } from "@vflow/ui";
import { NODE_CATALOG, type RFEdge, type RFNodeData } from "@vflow/workflow-schema";
import { Handle, type Node, type NodeProps, Position } from "@xyflow/react";

export function VFlowNodeCard({ data, selected }: NodeProps<Node<RFNodeData>>) {
	const meta = NODE_CATALOG.find((c) => c.type === data.nodeType);
	const accent = meta?.colorVar ?? "var(--vf-accent)";
	return (
		<div
			className="min-w-44 rounded-md px-3 py-2 shadow"
			style={{
				background: "var(--vf-surface-elevated)",
				border: `1.5px solid ${selected ? "var(--vf-accent)" : accent}`,
				color: "var(--vf-text)",
			}}
		>
			<Handle type="target" position={Position.Left} />
			<div className="vf-mono text-[10px] font-semibold" style={{ color: accent }}>
				{data.nodeType}
			</div>
			<div className="mt-0.5 text-xs font-medium">{data.label}</div>
			{data.runStatus && (
				<div className="mt-1">
					<StatusBadge status={data.runStatus} />
				</div>
			)}
			<Handle type="source" position={Position.Right} />
		</div>
	);
}

interface WorkflowInspectorProps {
	locale: "en" | "es";
	selectedNode?: Node<RFNodeData>;
	selectedEdge?: RFEdge;
	onUpdateEdgeCondition: (edgeId: string, condition: string | undefined) => void;
	onUpdateNodeLabel: (nodeId: string, label: string) => void;
	onUpdateNodeConfig: (nodeId: string, key: string, value: string) => void;
}

export function WorkflowInspector({
	locale,
	selectedNode,
	selectedEdge,
	onUpdateEdgeCondition,
	onUpdateNodeLabel,
	onUpdateNodeConfig,
}: WorkflowInspectorProps) {
	return (
		<Panel title={t(locale, "inspector")}>
			{selectedEdge ? (
				<div className="flex flex-col gap-2 text-xs">
					<div className="vf-mono" style={{ color: "var(--vf-text-muted)" }}>
						{selectedEdge.source} → {selectedEdge.target}
					</div>
					<FieldLabel htmlFor="edge-cond">{t(locale, "edge_condition")}</FieldLabel>
					<TextInput
						id="edge-cond"
						value={selectedEdge.label ?? ""}
						placeholder="true | false"
						className="vf-mono"
						onChange={(e) => onUpdateEdgeCondition(selectedEdge.id, e.target.value || undefined)}
					/>
				</div>
			) : !selectedNode ? (
				<p className="text-xs" style={{ color: "var(--vf-text-muted)" }}>
					Select a node or edge to inspect properties.
				</p>
			) : (
				<div className="flex flex-col gap-2 text-xs">
					<div className="vf-mono" style={{ color: "var(--vf-text-muted)" }}>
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
							<TextInput
								id={`node-cfg-${k}`}
								value={v}
								className="vf-mono"
								onChange={(e) => onUpdateNodeConfig(selectedNode.id, k, e.target.value)}
							/>
						</div>
					))}
				</div>
			)}
		</Panel>
	);
}
