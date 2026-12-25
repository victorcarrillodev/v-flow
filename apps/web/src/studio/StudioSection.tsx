import { ActionButton, Panel, type SemanticTone, TextInput, TONE_VARS } from "@vflow/ui";
import { Check, MessageSquareWarning } from "lucide-react";
import type { ReactNode } from "react";
import type { SectionReview } from "./tokenPresets.js";

export type CatalogTier = "tokens" | "atoms" | "molecules" | "organisms" | "composites";

export function SubLabel({ name, description }: { name: string; description?: string }) {
	return (
		<div className="mb-1.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
			<span className="vf-type-subtitle">{name}</span>
			{description && (
				<span className="text-xs" style={{ color: "var(--vf-text-muted)" }}>
					{description}
				</span>
			)}
		</div>
	);
}

const TIER_META: Record<CatalogTier, { label: string; tone: SemanticTone }> = {
	tokens: { label: "TIER 0 · TOKENS", tone: "verifying" },
	atoms: { label: "TIER 1 · ÁTOMOS", tone: "accent" },
	molecules: { label: "TIER 2 · MOLÉCULAS", tone: "running" },
	organisms: { label: "TIER 3 · ORGANISMOS", tone: "approval" },
	composites: { label: "TIER 4 · COMPUESTOS", tone: "succeeded" },
};

export function StudioSection({
	id,
	tier,
	title,
	description,
	sourceHint,
	tokensUsed,
	review,
	onChangeReview,
	children,
}: {
	id: string;
	tier: CatalogTier;
	title: string;
	description: string;
	sourceHint?: string;
	tokensUsed?: string[];
	review: SectionReview;
	onChangeReview: (next: SectionReview) => void;
	children: ReactNode;
}) {
	const tierInfo = TIER_META[tier];
	const tierVars = TONE_VARS[tierInfo.tone];

	return (
		<section id={id} className="scroll-mt-24">
			<Panel
				title={title}
				description={description}
				tone={
					review.status === "ok"
						? "succeeded"
						: review.status === "fix"
							? "approval"
							: tierInfo.tone
				}
				actions={
					<div className="flex flex-wrap items-center gap-1.5">
						<span
							className="vf-mono rounded px-2 py-0.5 text-xs font-semibold"
							style={{
								background: tierVars.bg,
								border: `1px solid ${tierVars.border}`,
								color: tierVars.fg,
							}}
						>
							{tierInfo.label}
						</span>
						<ActionButton
							size="sm"
							variant={review.status === "ok" ? "success" : "default"}
							icon={<Check size={12} />}
							onClick={() =>
								onChangeReview({ ...review, status: review.status === "ok" ? "pending" : "ok" })
							}
						>
							OK
						</ActionButton>
						<ActionButton
							size="sm"
							variant={review.status === "fix" ? "amber" : "default"}
							icon={<MessageSquareWarning size={12} />}
							onClick={() =>
								onChangeReview({ ...review, status: review.status === "fix" ? "pending" : "fix" })
							}
						>
							Corregir
						</ActionButton>
					</div>
				}
			>
				{(sourceHint || (tokensUsed && tokensUsed.length > 0)) && (
					<div
						className="mb-3 flex flex-wrap items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs"
						style={{
							background: "var(--vf-surface-sunken)",
							border: "1px solid var(--vf-border-subtle)",
						}}
					>
						{sourceHint && (
							<span className="vf-mono font-semibold" style={{ color: "var(--vf-text-secondary)" }}>
								Archivo: {sourceHint}
							</span>
						)}
						{tokensUsed && tokensUsed.length > 0 && (
							<span className="text-xs" style={{ color: "var(--vf-text-muted)" }}>
								Tokens:
							</span>
						)}
						{tokensUsed?.map((tok) => (
							<span
								key={tok}
								className="vf-mono rounded px-1.5 py-0.5 text-xs"
								style={{
									background: "var(--vf-surface-elevated)",
									border: "1px solid var(--vf-border)",
									color: "var(--vf-text-muted)",
								}}
							>
								{tok}
							</span>
						))}
					</div>
				)}
				{review.status === "fix" && (
					<div className="mb-3">
						<TextInput
							aria-label={`Nota para ${title}`}
							value={review.note}
							onChange={(e) => onChangeReview({ ...review, note: e.target.value })}
							placeholder="Describe exactamente qué ajustar en esta sección..."
							className="w-full"
						/>
					</div>
				)}
				{children}
			</Panel>
		</section>
	);
}
