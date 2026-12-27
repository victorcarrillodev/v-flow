import type { Agent } from "@vflow/api-client";
import {
	ActionButton,
	FieldLabel,
	getWorkflowNodeTone,
	IconWell,
	type Locale,
	Panel,
	TextInput,
	TONE_VARS,
	t,
	WorkflowNodeIcon,
} from "@vflow/ui";
import { NODE_CATALOG, type RFEdge, type RFNodeData } from "@vflow/workflow-schema";
import type { Node } from "@xyflow/react";
import {
	ArrowLeft,
	ArrowRight,
	Copy,
	GitCommitHorizontal,
	Settings2,
	Trash2,
	X,
} from "lucide-react";
import { WORKFLOW_NODE_ARCHETYPE } from "../WorkflowNodes.js";
import {
	CONFIG_FIELD_LABELS,
	CONFIG_SELECT_OPTIONS,
	EDGE_PRESETS,
	renderConfigControl,
} from "./inspectorConfigControl.js";

export interface WorkflowInspectorProps {
	locale: Locale;
	agents?: Agent[];
	nodes?: Node<RFNodeData>[];
	edges?: RFEdge[];
	selectedNode?: Node<RFNodeData>;
	selectedEdge?: RFEdge;
	onSelectNode?: (nodeId: string) => void;
	onSelectEdge?: (edgeId: string) => void;
	onUpdateEdgeCondition: (edgeId: string, condition: string | undefined) => void;
	onDeleteEdge: (edgeId: string) => void;
	onUpdateNodeLabel: (nodeId: string, label: string) => void;
	onUpdateNodeConfig: (nodeId: string, key: string, value: string) => void;
	onDuplicateNode?: (nodeId: string) => void;
	onDeleteNode: (nodeId: string) => void;
	onClose?: () => void;
}

export function WorkflowInspector({
	locale,
	agents = [],
	nodes = [],
	edges = [],
	selectedNode,
	selectedEdge,
	onSelectNode,
	onSelectEdge,
	onUpdateEdgeCondition,
	onDeleteEdge,
	onUpdateNodeLabel,
	onUpdateNodeConfig,
	onDuplicateNode,
	onDeleteNode,
	onClose,
}: WorkflowInspectorProps) {
	const nodeTone = selectedNode ? getWorkflowNodeTone(selectedNode.data.nodeType) : "neutral";
	const toneVars = TONE_VARS[nodeTone];
	const sourceNode = selectedEdge ? nodes.find((n) => n.id === selectedEdge.source) : undefined;
	const targetNode = selectedEdge ? nodes.find((n) => n.id === selectedEdge.target) : undefined;

	const incomingEdges = selectedNode ? edges.filter((e) => e.target === selectedNode.id) : [];
	const outgoingEdges = selectedNode ? edges.filter((e) => e.source === selectedNode.id) : [];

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
			className="flex min-h-0 flex-col"
			bodyClassName="min-h-0 flex-1 overflow-y-auto p-3"
			actions={
				onClose ? (
					<button
						type="button"
						onClick={onClose}
						aria-label={t(locale, "wf_close_inspector")}
						title={t(locale, "wf_close_inspector")}
						className="vf-btn vf-btn-ghost p-1"
						style={{ color: "var(--vf-text-muted)" }}
					>
						<X size={14} aria-hidden="true" />
					</button>
				) : undefined
			}
		>
			{selectedEdge ? (
				<div className="flex flex-col gap-3 text-sm">
					<div
						className="flex flex-col gap-1.5 rounded-md p-2.5"
						style={{
							background: "var(--vf-surface-elevated)",
							border: "1px solid var(--vf-border-subtle)",
						}}
					>
						<div
							className="flex items-center gap-1.5 text-xs"
							style={{ color: "var(--vf-text-muted)" }}
						>
							<GitCommitHorizontal size={12} aria-hidden="true" />
							<span className="vf-mono truncate">{selectedEdge.id}</span>
						</div>
						<div className="flex flex-wrap items-center gap-1.5 text-xs font-semibold">
							<span className="inline-flex items-center gap-1">
								<span
									aria-hidden="true"
									className="h-2 w-2 rounded-full"
									style={{ background: "var(--vf-accent)" }}
								/>
								{sourceNode && <WorkflowNodeIcon type={sourceNode.data.nodeType} size={12} />}
								<span>{sourceNode?.data.label ?? selectedEdge.source}</span>
							</span>
							<span aria-hidden="true" style={{ color: "var(--vf-accent-fg)" }}>
								→
							</span>
							<span className="inline-flex items-center gap-1">
								<span
									aria-hidden="true"
									className="h-2 w-2 rounded-[2px]"
									style={{ border: "1.5px solid var(--vf-accent)" }}
								/>
								{targetNode && <WorkflowNodeIcon type={targetNode.data.nodeType} size={12} />}
								<span>{targetNode?.data.label ?? selectedEdge.target}</span>
							</span>
						</div>
					</div>

					<div className="flex flex-col gap-1">
						<FieldLabel htmlFor="edge-cond">{t(locale, "edge_condition")}</FieldLabel>
						<TextInput
							id="edge-cond"
							value={selectedEdge.label ?? ""}
							placeholder="passed | approved | true | false"
							className="vf-mono"
							onChange={(e) => onUpdateEdgeCondition(selectedEdge.id, e.target.value || undefined)}
						/>
					</div>

					<div className="flex flex-col gap-1.5">
						<span
							className="vf-mono text-[10px] font-semibold uppercase"
							style={{ color: "var(--vf-text-muted)" }}
						>
							{t(locale, "wf_quick_conditions")}
						</span>
						<div className="flex flex-wrap gap-1.5">
							{EDGE_PRESETS.map((preset) => {
								const active = selectedEdge.label === preset.value;
								const pv = TONE_VARS[preset.tone];
								return (
									<button
										key={preset.value}
										type="button"
										onClick={() => onUpdateEdgeCondition(selectedEdge.id, preset.value)}
										className="vf-mono cursor-pointer rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors"
										style={{
											background: active ? pv.bg : "var(--vf-surface-elevated)",
											border: `1px solid ${active ? pv.border : "var(--vf-border)"}`,
											color: active ? pv.fg : "var(--vf-text-secondary)",
										}}
									>
										{preset.value}
									</button>
								);
							})}
							{selectedEdge.label && (
								<button
									type="button"
									onClick={() => onUpdateEdgeCondition(selectedEdge.id, undefined)}
									className="vf-mono cursor-pointer rounded-full px-2 py-0.5 text-[11px]"
									style={{
										background: "var(--vf-surface-sunken)",
										border: "1px solid var(--vf-border-subtle)",
										color: "var(--vf-text-muted)",
									}}
								>
									{t(locale, "wf_clear")}
								</button>
							)}
						</div>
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
				<div
					className="rounded-md p-3 text-xs leading-relaxed"
					style={{
						background: "var(--vf-surface-elevated)",
						border: "1px dashed var(--vf-border-strong)",
						color: "var(--vf-text-muted)",
					}}
				>
					{t(locale, "wf_inspector_empty")}
				</div>
			) : (
				<div className="flex flex-col gap-3 text-sm">
					<div
						className="flex items-center justify-between gap-2 rounded-md p-2.5"
						style={{
							background: toneVars.bg,
							border: `1px solid ${toneVars.border}`,
						}}
					>
						<div className="flex min-w-0 items-center gap-2">
							<IconWell tone={nodeTone} size="sm">
								<WorkflowNodeIcon type={selectedNode.data.nodeType} size={13} />
							</IconWell>
							<div className="min-w-0">
								<div
									className="vf-mono truncate text-[10px] font-bold uppercase"
									style={{ color: toneVars.fg }}
								>
									{WORKFLOW_NODE_ARCHETYPE[selectedNode.data.nodeType].shortTag}
								</div>
								<div
									className="truncate text-xs font-medium"
									style={{ color: "var(--vf-text-secondary)" }}
								>
									{WORKFLOW_NODE_ARCHETYPE[selectedNode.data.nodeType].shapeName[locale]}
								</div>
							</div>
						</div>
						<span
							className="vf-mono shrink-0 rounded px-1.5 py-0.5 text-[11px]"
							style={{
								background: "var(--vf-surface)",
								border: "1px solid var(--vf-border-subtle)",
								color: "var(--vf-text-muted)",
							}}
						>
							{selectedNode.id}
						</span>
					</div>

					<div className="flex flex-col gap-1">
						<FieldLabel htmlFor="node-label">{t(locale, "wf_label_field")}</FieldLabel>
						<TextInput
							id="node-label"
							value={selectedNode.data.label}
							onChange={(e) => onUpdateNodeLabel(selectedNode.id, e.target.value)}
						/>
					</div>

					{Object.entries({
						...Object.fromEntries(
							Object.entries(CONFIG_SELECT_OPTIONS[selectedNode.data.nodeType] ?? {}).map(
								([k, opts]) => [k, opts?.[0] ?? ""],
							),
						),
						...(NODE_CATALOG.find((c) => c.type === selectedNode.data.nodeType)?.defaultConfig ??
							{}),
						...selectedNode.data.config,
					} as Record<string, string>).map(([k, v]) => {
						const fieldLabel = CONFIG_FIELD_LABELS[k]?.[locale] ?? k;
						return (
							<div key={k} className="flex flex-col gap-1">
								<FieldLabel htmlFor={`node-cfg-${k}`}>{fieldLabel}</FieldLabel>
								{renderConfigControl({
									nodeId: selectedNode.id,
									nodeType: selectedNode.data.nodeType,
									fieldKey: k,
									value: v ?? "",
									agents,
									onChange: onUpdateNodeConfig,
								})}
							</div>
						);
					})}

					{edges.length > 0 && (
						<div
							className="flex flex-col gap-1.5 border-t pt-2.5"
							style={{ borderColor: "var(--vf-border-subtle)" }}
						>
							<span
								className="vf-mono text-[10px] font-semibold uppercase"
								style={{ color: "var(--vf-text-muted)" }}
							>
								{t(locale, "wf_connections")}
							</span>
							{incomingEdges.length === 0 && outgoingEdges.length === 0 ? (
								<span className="text-xs" style={{ color: "var(--vf-text-muted)" }}>
									{t(locale, "wf_no_connections")}
								</span>
							) : (
								<div className="flex flex-col gap-1">
									{incomingEdges.map((edge) => {
										const peer = nodes.find((n) => n.id === edge.source);
										return (
											<button
												key={edge.id}
												type="button"
												onClick={() =>
													onSelectEdge ? onSelectEdge(edge.id) : onSelectNode?.(edge.source)
												}
												className="flex cursor-pointer items-center justify-between gap-1.5 rounded px-2 py-1 text-left text-xs transition-colors hover:bg-[var(--vf-surface-hover)]"
												style={{
													background: "var(--vf-surface-elevated)",
													border: "1px solid var(--vf-border-subtle)",
												}}
											>
												<span className="flex min-w-0 items-center gap-1.5">
													<ArrowLeft
														size={11}
														aria-hidden="true"
														style={{ color: "var(--vf-text-muted)" }}
													/>
													<span className="truncate font-medium">
														{t(locale, "wf_incoming")}: {peer?.data.label ?? edge.source}
													</span>
												</span>
												{edge.label && (
													<span
														className="vf-mono shrink-0 text-[10px]"
														style={{ color: "var(--vf-accent-fg)" }}
													>
														{edge.label}
													</span>
												)}
											</button>
										);
									})}
									{outgoingEdges.map((edge) => {
										const peer = nodes.find((n) => n.id === edge.target);
										return (
											<button
												key={edge.id}
												type="button"
												onClick={() =>
													onSelectEdge ? onSelectEdge(edge.id) : onSelectNode?.(edge.target)
												}
												className="flex cursor-pointer items-center justify-between gap-1.5 rounded px-2 py-1 text-left text-xs transition-colors hover:bg-[var(--vf-surface-hover)]"
												style={{
													background: "var(--vf-surface-elevated)",
													border: "1px solid var(--vf-border-subtle)",
												}}
											>
												<span className="flex min-w-0 items-center gap-1.5">
													<ArrowRight
														size={11}
														aria-hidden="true"
														style={{ color: "var(--vf-accent-fg)" }}
													/>
													<span className="truncate font-medium">
														{t(locale, "wf_outgoing")}: {peer?.data.label ?? edge.target}
													</span>
												</span>
												{edge.label && (
													<span
														className="vf-mono shrink-0 text-[10px]"
														style={{ color: "var(--vf-accent-fg)" }}
													>
														{edge.label}
													</span>
												)}
											</button>
										);
									})}
								</div>
							)}
						</div>
					)}

					<div className="flex flex-wrap gap-2 pt-1">
						{onDuplicateNode && (
							<ActionButton
								size="sm"
								icon={<Copy size={12} aria-hidden="true" />}
								onClick={() => onDuplicateNode(selectedNode.id)}
							>
								{t(locale, "wf_duplicate_node")}
							</ActionButton>
						)}
						<ActionButton
							size="sm"
							variant="danger"
							icon={<Trash2 size={12} aria-hidden="true" />}
							onClick={() => onDeleteNode(selectedNode.id)}
						>
							{t(locale, "delete_node")}
						</ActionButton>
					</div>
				</div>
			)}
		</Panel>
	);
}
