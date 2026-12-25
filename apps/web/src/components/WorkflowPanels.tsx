import type { Agent } from "@vflow/api-client";
import {
	ActionButton,
	FieldLabel,
	getWorkflowNodeTone,
	IconWell,
	type Locale,
	Panel,
	SelectInput,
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
import type { Node } from "@xyflow/react";
import {
	ArrowLeft,
	ArrowRight,
	Code2,
	Copy,
	GitCommitHorizontal,
	Layers,
	Plus,
	Search,
	Settings2,
	Trash2,
} from "lucide-react";
import { type DragEvent, useMemo, useState } from "react";
import { WORKFLOW_NODE_ARCHETYPE, WorkflowNodeShapeGlyph } from "./WorkflowNodes.js";

export { VFlowEdge, WorkflowCanvas } from "./WorkflowCanvas.js";
export { VFlowNodeCard, WorkflowNodeShapeGlyph, WorkflowNodeVisual } from "./WorkflowNodes.js";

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

type PaletteFilterId = "all" | "Control" | "Execution" | "Governance" | "Quality";

const PALETTE_GROUPS: Array<{
	id: Exclude<PaletteFilterId, "all">;
	labelKey:
		| "wf_cat_control"
		| "wf_cat_execution"
		| "wf_cat_governance"
		| "wf_cat_quality_workspace";
	categories: string[];
}> = [
	{ id: "Control", labelKey: "wf_cat_control", categories: ["Control"] },
	{ id: "Execution", labelKey: "wf_cat_execution", categories: ["Execution"] },
	{ id: "Governance", labelKey: "wf_cat_governance", categories: ["Governance"] },
	{ id: "Quality", labelKey: "wf_cat_quality_workspace", categories: ["Quality", "Workspace"] },
];

const CONFIG_FIELD_LABELS: Record<string, { en: string; es: string }> = {
	agent_id: { en: "Agent", es: "Agente" },
	prompt: { en: "Prompt", es: "Prompt" },
	title: { en: "Task title", es: "Título de tarea" },
	expr: { en: "Condition expression", es: "Expresión de condición" },
	capabilities: { en: "Capabilities", es: "Capacidades" },
	reason: { en: "Approval reason", es: "Motivo de aprobación" },
	levels: { en: "Check levels", es: "Niveles de verificación" },
	operation: { en: "Git operation", es: "Operación Git" },
	event: { en: "Trigger event", es: "Evento disparador" },
	scope: { en: "Scope", es: "Ámbito" },
	risk: { en: "Risk level", es: "Nivel de riesgo" },
};

export function WorkflowNodePalette({
	locale,
	onDragStart,
	onAddNode,
}: {
	locale: Locale;
	onDragStart: (e: DragEvent, entry: NodeCatalogEntry) => void;
	onAddNode: (entry: NodeCatalogEntry) => void;
}) {
	const [query, setQuery] = useState("");
	const [category, setCategory] = useState<PaletteFilterId>("all");

	const filtered = useMemo(() => {
		const q = query.trim().toLowerCase();
		return NODE_CATALOG.filter((entry) => {
			if (category !== "all") {
				const group = PALETTE_GROUPS.find((g) => g.id === category);
				if (group && !group.categories.includes(entry.category)) return false;
			}
			if (!q) return true;
			return (
				entry.label.toLowerCase().includes(q) ||
				entry.type.toLowerCase().includes(q) ||
				entry.category.toLowerCase().includes(q)
			);
		});
	}, [query, category]);

	return (
		<Panel
			title={t(locale, "wf_palette_title")}
			icon={<Layers size={13} />}
			tone="accent"
			actions={
				<span
					className="vf-mono rounded-full px-2 py-0.5 text-[11px] font-semibold"
					style={{
						background: "var(--vf-accent-bg)",
						border: "1px solid var(--vf-accent-border)",
						color: "var(--vf-accent-fg)",
					}}
				>
					{NODE_CATALOG.length}
				</span>
			}
		>
			<div className="flex flex-col gap-2.5">
				<div className="relative">
					<Search
						size={12}
						aria-hidden="true"
						className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2"
						style={{ color: "var(--vf-text-muted)" }}
					/>
					<TextInput
						aria-label={t(locale, "wf_filter_nodes")}
						value={query}
						onChange={(e) => setQuery(e.target.value)}
						placeholder={t(locale, "wf_filter_nodes")}
						className="pl-7 text-xs"
					/>
				</div>

				<div className="flex flex-wrap gap-1">
					<button
						type="button"
						onClick={() => setCategory("all")}
						className="cursor-pointer rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors"
						style={{
							background: category === "all" ? "var(--vf-accent-bg)" : "var(--vf-surface-elevated)",
							border: `1px solid ${category === "all" ? "var(--vf-accent-border)" : "var(--vf-border)"}`,
							color: category === "all" ? "var(--vf-accent-fg)" : "var(--vf-text-muted)",
						}}
					>
						{t(locale, "wf_cat_all")}
					</button>
					{PALETTE_GROUPS.map((g) => {
						const active = category === g.id;
						return (
							<button
								key={g.id}
								type="button"
								onClick={() => setCategory(g.id)}
								className="cursor-pointer rounded-full px-2 py-0.5 text-[11px] font-medium transition-colors"
								style={{
									background: active ? "var(--vf-accent-bg)" : "var(--vf-surface-elevated)",
									border: `1px solid ${active ? "var(--vf-accent-border)" : "var(--vf-border)"}`,
									color: active ? "var(--vf-accent-fg)" : "var(--vf-text-muted)",
								}}
							>
								{t(locale, g.labelKey)}
							</button>
						);
					})}
				</div>

				<div className="flex flex-col gap-3">
					{PALETTE_GROUPS.map((group) => {
						const entries = filtered.filter((e) => group.categories.includes(e.category));
						if (entries.length === 0) return null;
						return (
							<div key={group.id} className="flex flex-col gap-1.5">
								<div
									className="vf-mono px-0.5 text-[10px] font-semibold tracking-wider uppercase"
									style={{ color: "var(--vf-text-subtle)" }}
								>
									{t(locale, group.labelKey)}
								</div>
								<div className="grid grid-cols-2 gap-1.5 md:grid-cols-1">
									{entries.map((entry) => {
										const tone = getWorkflowNodeTone(entry.type);
										const v = TONE_VARS[tone];
										return (
											<button
												key={entry.type}
												type="button"
												draggable
												onDragStart={(e) => onDragStart(e, entry)}
												onClick={() => onAddNode(entry)}
												className="vf-card vf-card-interactive group flex cursor-grab items-center gap-2 px-2 py-1.5 text-left text-sm active:cursor-grabbing"
												style={{ borderLeft: `3px solid ${v.solid}` }}
											>
												<WorkflowNodeShapeGlyph type={entry.type} />
												<div className="min-w-0 flex-1">
													<div className="text-[13px] leading-snug font-medium">{entry.label}</div>
													<div
														className="vf-mono truncate text-[10px]"
														style={{ color: "var(--vf-text-muted)" }}
													>
														{WORKFLOW_NODE_ARCHETYPE[entry.type].shortTag}
													</div>
												</div>
												<Plus
													size={12}
													aria-hidden="true"
													className="shrink-0 opacity-45 transition-opacity group-hover:opacity-100"
													style={{ color: v.fg }}
												/>
											</button>
										);
									})}
								</div>
							</div>
						);
					})}
				</div>
			</div>
		</Panel>
	);
}

interface WorkflowInspectorProps {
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
}

const EDGE_PRESETS: Array<{ value: string; tone: "succeeded" | "failed" }> = [
	{ value: "passed", tone: "succeeded" },
	{ value: "approved", tone: "succeeded" },
	{ value: "true", tone: "succeeded" },
	{ value: "false", tone: "failed" },
];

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

					{Object.entries(selectedNode.data.config).map(([k, v]) => {
						const fieldLabel = CONFIG_FIELD_LABELS[k]?.[locale] ?? k;
						return (
							<div key={k} className="flex flex-col gap-1">
								<FieldLabel htmlFor={`node-cfg-${k}`}>{fieldLabel}</FieldLabel>
								{selectedNode.data.nodeType === "agent" && k === "agent_id" && agents.length > 0 ? (
									<SelectInput
										id={`node-cfg-${k}`}
										value={v}
										className="vf-mono w-full"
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
										className="vf-mono w-full"
										onChange={(e) => onUpdateNodeConfig(selectedNode.id, k, e.target.value)}
									>
										<option value="create_worktree">create_worktree</option>
										<option value="capture_diff">capture_diff</option>
										<option value="integrate">integrate</option>
									</SelectInput>
								) : k === "prompt" || k === "reason" ? (
									<TextArea
										id={`node-cfg-${k}`}
										value={v}
										rows={3}
										className="vf-mono"
										onChange={(e) => onUpdateNodeConfig(selectedNode.id, k, e.target.value)}
									/>
								) : (
									<TextInput
										id={`node-cfg-${k}`}
										value={v}
										className="vf-mono"
										onChange={(e) => onUpdateNodeConfig(selectedNode.id, k, e.target.value)}
									/>
								)}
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

export function WorkflowYamlPanel({
	locale,
	yamlText,
	onYamlChange,
	onApply,
}: {
	locale: Locale;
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
