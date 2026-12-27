import { getWorkflowNodeTone, type Locale, Panel, TextInput, TONE_VARS, t } from "@vflow/ui";
import { NODE_CATALOG, type NodeCatalogEntry } from "@vflow/workflow-schema";
import { Layers, Plus, Search } from "lucide-react";
import { type DragEvent, useMemo, useState } from "react";
import { WORKFLOW_NODE_ARCHETYPE, WorkflowNodeShapeGlyph } from "../WorkflowNodes.js";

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
			className="flex min-h-0 flex-col"
			bodyClassName="min-h-0 flex-1 overflow-y-auto p-2.5"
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
			<div className="flex flex-col gap-2">
				<TextInput
					aria-label={t(locale, "wf_filter_nodes")}
					leadingIcon={<Search size={12} />}
					value={query}
					onChange={(e) => setQuery(e.target.value)}
					placeholder={t(locale, "wf_filter_nodes")}
					className="w-full"
					inputClassName="py-1.5 text-xs"
				/>

				<div className="flex flex-wrap gap-1">
					<button
						type="button"
						aria-pressed={category === "all"}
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
								aria-pressed={active}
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

				<div className="flex flex-col gap-2">
					{filtered.length === 0 ? (
						<div className="py-4 text-center text-xs" style={{ color: "var(--vf-text-muted)" }}>
							{t(locale, "empty")}
						</div>
					) : (
						PALETTE_GROUPS.map((group) => {
							const entries = filtered.filter((e) => group.categories.includes(e.category));
							if (entries.length === 0) return null;
							return (
								<div key={group.id} className="flex flex-col gap-1">
									<div
										className="vf-mono px-0.5 text-[10px] font-semibold tracking-wider uppercase"
										style={{ color: "var(--vf-text-subtle)" }}
									>
										{t(locale, group.labelKey)}
									</div>
									<div className="grid grid-cols-2 gap-1 md:grid-cols-1">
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
													className="vf-card vf-card-interactive group flex cursor-grab items-center gap-2 px-2 py-1 text-left text-xs active:cursor-grabbing"
													style={{ borderLeft: `3px solid ${v.solid}` }}
												>
													<WorkflowNodeShapeGlyph type={entry.type} />
													<div className="min-w-0 flex-1">
														<div className="truncate text-xs leading-tight font-medium">
															{entry.label}
														</div>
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
						})
					)}
				</div>
			</div>
		</Panel>
	);
}
