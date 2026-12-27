import {
	AgentAdapterIcon,
	CapabilityCategoryIcon,
	getCapabilityCategoryTone,
	getWorkflowNodeTone,
	IconWell,
	WorkflowNodeIcon,
} from "@vflow/ui";
import { NODE_CATALOG } from "@vflow/workflow-schema";
import { Sparkles } from "lucide-react";
import { StudioSection, SubLabel } from "./StudioSection.js";
import type { SectionReview } from "./tokenPresets.js";

const CAP_CATEGORIES = [
	"all",
	"skill",
	"project_skill",
	"hook",
	"mcp",
	"rule",
	"tool",
	"extension",
];

const AGENT_TYPES = [
	"claude",
	"codex",
	"gemini",
	"opencode",
	"antigravity",
	"aider",
	"cursor",
	"copilot",
	"qwen",
	"generic-cli",
	"mock",
];

export function IconAtomSection({
	review,
	onChangeReview,
}: {
	review: SectionReview;
	onChangeReview: (next: SectionReview) => void;
}) {
	return (
		<StudioSection
			id="atoms-icons"
			tier="atoms"
			title="5. Iconografía Semántica & IconWell"
			description="Contenedor IconWell (xs/sm/md/lg), 10 nodos Workflow, 8 categorías Capability Hub y 11 adaptadores."
			sourceHint="packages/ui/src/components/Icons.tsx"
			tokensUsed={["--vf-<tone>-bg", "--vf-<tone>-border", "--vf-<tone>-fg"]}
			review={review}
			onChangeReview={onChangeReview}
		>
			<div className="flex flex-col gap-4">
				<div>
					<SubLabel
						name="IconWell"
						description="Contenedor cuadrado redondeado para iconos semánticos (xs 20px · sm 24px · md 32px · lg 40px)"
					/>
					<div className="flex flex-wrap items-center gap-2">
						{(["xs", "sm", "md", "lg"] as const).map((sz) => (
							<IconWell key={sz} tone="accent" size={sz}>
								<Sparkles size={sz === "xs" ? 11 : sz === "sm" ? 13 : sz === "md" ? 15 : 18} />
							</IconWell>
						))}
					</div>
				</div>

				<div>
					<SubLabel
						name="WorkflowNodeIcon"
						description="10 iconos para cada tipo de nodo en el Workflow Designer"
					/>
					<div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
						{NODE_CATALOG.map((entry) => (
							<div key={entry.type} className="vf-card flex items-center gap-2 px-2.5 py-2 text-sm">
								<IconWell tone={getWorkflowNodeTone(entry.type)} size="sm">
									<WorkflowNodeIcon type={entry.type} size={13} />
								</IconWell>
								<span className="truncate font-medium">{entry.label}</span>
							</div>
						))}
					</div>
				</div>

				<div>
					<SubLabel
						name="CapabilityCategoryIcon"
						description="8 iconos de categorías del Capability Hub (skills, hooks, MCP, reglas, tools)"
					/>
					<div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
						{CAP_CATEGORIES.map((cat) => (
							<div key={cat} className="vf-card flex items-center gap-1.5 px-2 py-1.5 text-sm">
								<IconWell tone={getCapabilityCategoryTone(cat)} size="xs">
									<CapabilityCategoryIcon category={cat} size={11} />
								</IconWell>
								<span className="vf-mono truncate text-xs">{cat}</span>
							</div>
						))}
					</div>
				</div>

				<div>
					<SubLabel
						name="AgentAdapterIcon & ProviderMarks"
						description="11 adaptadores CLI y marcas SVG offline de proveedores"
					/>
					<div className="flex flex-wrap gap-2">
						{AGENT_TYPES.map((ad) => (
							<div key={ad} className="vf-card flex items-center gap-2 px-2.5 py-1.5 text-sm">
								<IconWell tone="succeeded" size="xs">
									<AgentAdapterIcon adapterType={ad} size={12} />
								</IconWell>
								<span className="vf-mono text-xs">{ad}</span>
							</div>
						))}
					</div>
				</div>
			</div>
		</StudioSection>
	);
}
