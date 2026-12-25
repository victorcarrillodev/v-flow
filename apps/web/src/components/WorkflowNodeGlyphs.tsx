import { getWorkflowNodeTone, TONE_VARS } from "@vflow/ui";
import type { NodeType } from "@vflow/workflow-schema";

export type WorkflowNodeShape =
	| "launch-capsule"
	| "stop-octagon"
	| "diamond-decision"
	| "waisted-bus"
	| "compute-cartridge"
	| "folded-ticket"
	| "layered-stack"
	| "security-gate"
	| "audit-seal"
	| "cli-terminal";

export const WORKFLOW_NODE_ARCHETYPE: Record<
	NodeType,
	{ shape: WorkflowNodeShape; shortTag: string; shapeName: { en: string; es: string } }
> = {
	trigger: {
		shape: "launch-capsule",
		shortTag: "START",
		shapeName: { en: "Launch Capsule", es: "Cápsula de inicio" },
	},
	end: {
		shape: "stop-octagon",
		shortTag: "END",
		shapeName: { en: "Stop Octagon", es: "Octágono terminal" },
	},
	condition: {
		shape: "diamond-decision",
		shortTag: "IF / BRANCH",
		shapeName: { en: "Decision Diamond", es: "Rombo de decisión" },
	},
	parallel_merge: {
		shape: "waisted-bus",
		shortTag: "FORK / JOIN",
		shapeName: { en: "Waisted Bus Hub", es: "Bus con cintura" },
	},
	agent: {
		shape: "compute-cartridge",
		shortTag: "AGENT",
		shapeName: { en: "Tabbed Cartridge", es: "Cartucho con pestaña" },
	},
	task: {
		shape: "folded-ticket",
		shortTag: "TASK",
		shapeName: { en: "Folded-Corner Sheet", es: "Hoja con doblez" },
	},
	capability_resolver: {
		shape: "layered-stack",
		shortTag: "CAPABILITIES",
		shapeName: { en: "Layered 3-Sheet Stack", es: "Mazo de 3 capas" },
	},
	approval: {
		shape: "security-gate",
		shortTag: "HUMAN GATE",
		shapeName: { en: "Dashed Barrier Gate", es: "Compuerta discontinua" },
	},
	verification: {
		shape: "audit-seal",
		shortTag: "VERIFY",
		shapeName: { en: "Beveled Audit Seal", es: "Sello biselado" },
	},
	git_operation: {
		shape: "cli-terminal",
		shortTag: "GIT WORKSPACE",
		shapeName: { en: "CLI Terminal Window", es: "Ventana terminal CLI" },
	},
};

/**
 * Crisp 22x16 miniature silhouette matching each node's real geometric form
 * on the canvas, used inside the node palette.
 */
export function WorkflowNodeShapeGlyph({ type }: { type: NodeType }) {
	const tone = getWorkflowNodeTone(type);
	const v = TONE_VARS[tone];
	const shape = WORKFLOW_NODE_ARCHETYPE[type].shape;

	switch (shape) {
		case "launch-capsule":
			return (
				<svg width="22" height="16" viewBox="0 0 22 16" aria-hidden="true" className="shrink-0">
					<path
						d="M 8 2 H 18 A 2 2 0 0 1 20 4 V 12 A 2 2 0 0 1 18 14 H 8 A 6 6 0 0 1 8 2 Z"
						fill={v.bg}
						stroke={v.solid}
						strokeWidth="1.5"
					/>
					<circle cx="7.5" cy="8" r="2.5" fill={v.solid} />
				</svg>
			);
		case "stop-octagon":
			return (
				<svg width="22" height="16" viewBox="0 0 22 16" aria-hidden="true" className="shrink-0">
					<polygon
						points="5.5,2 16.5,2 20,5.5 20,10.5 16.5,14 5.5,14 2,10.5 2,5.5"
						fill={v.bg}
						stroke={v.solid}
						strokeWidth="1.5"
					/>
					<circle cx="15" cy="8" r="2" fill={v.solid} />
				</svg>
			);
		case "diamond-decision":
			return (
				<svg width="22" height="16" viewBox="0 0 22 16" aria-hidden="true" className="shrink-0">
					<polygon
						points="5.5,2 16.5,2 20.5,8 16.5,14 5.5,14 1.5,8"
						fill={v.bg}
						stroke={v.solid}
						strokeWidth="1.5"
					/>
				</svg>
			);
		case "waisted-bus":
			return (
				<svg width="22" height="16" viewBox="0 0 22 16" aria-hidden="true" className="shrink-0">
					<path
						d="M 2,3 H 8 L 9.5,5 H 12.5 L 14,3 H 20 V 13 H 14 L 12.5,11 H 9.5 L 8,13 H 2 Z"
						fill={v.bg}
						stroke={v.solid}
						strokeWidth="1.4"
					/>
				</svg>
			);
		case "compute-cartridge":
			return (
				<svg width="22" height="16" viewBox="0 0 22 16" aria-hidden="true" className="shrink-0">
					<path
						d="M 2,5 V 3 A 1 1 0 0 1 3,2 H 9 A 1 1 0 0 1 10,3 V 5 H 19 A 1 1 0 0 1 20,6 V 13 A 1 1 0 0 1 19,14 H 3 A 1 1 0 0 1 2,13 Z"
						fill={v.bg}
						stroke={v.solid}
						strokeWidth="1.4"
					/>
					<rect x="2.5" y="2.5" width="7" height="2.2" fill={v.solid} />
				</svg>
			);
		case "folded-ticket":
			return (
				<svg width="22" height="16" viewBox="0 0 22 16" aria-hidden="true" className="shrink-0">
					<polygon
						points="2,2 15.5,2 20,6.5 20,14 2,14"
						fill={v.bg}
						stroke={v.border}
						strokeWidth="1.3"
					/>
					<polyline
						points="15.5,2 15.5,6.5 20,6.5"
						fill="none"
						stroke={v.solid}
						strokeWidth="1.3"
					/>
					<line x1="3" y1="2.5" x2="3" y2="13.5" stroke={v.solid} strokeWidth="2.5" />
				</svg>
			);
		case "layered-stack":
			return (
				<svg width="22" height="16" viewBox="0 0 22 16" aria-hidden="true" className="shrink-0">
					<rect
						x="5"
						y="5"
						width="15"
						height="9"
						rx="1.5"
						fill="none"
						stroke={v.border}
						strokeWidth="1"
					/>
					<rect
						x="3.5"
						y="3.5"
						width="15"
						height="9"
						rx="1.5"
						fill="var(--vf-surface)"
						stroke={v.border}
						strokeWidth="1"
					/>
					<rect
						x="2"
						y="2"
						width="15"
						height="9"
						rx="1.5"
						fill={v.bg}
						stroke={v.solid}
						strokeWidth="1.4"
					/>
				</svg>
			);
		case "security-gate":
			return (
				<svg width="22" height="16" viewBox="0 0 22 16" aria-hidden="true" className="shrink-0">
					<polygon
						points="4.5,2 17.5,2 20,4.5 20,14 2,14 2,4.5"
						fill={v.bg}
						stroke={v.solid}
						strokeWidth="1.4"
						strokeDasharray="3 1.5"
					/>
				</svg>
			);
		case "audit-seal":
			return (
				<svg width="22" height="16" viewBox="0 0 22 16" aria-hidden="true" className="shrink-0">
					<polygon
						points="2,2 20,2 20,10.5 16.5,14 5.5,14 2,10.5"
						fill={v.bg}
						stroke={v.border}
						strokeWidth="1.2"
					/>
					<line x1="5" y1="13" x2="17" y2="13" stroke={v.solid} strokeWidth="2.4" />
				</svg>
			);
		case "cli-terminal":
			return (
				<svg width="22" height="16" viewBox="0 0 22 16" aria-hidden="true" className="shrink-0">
					<rect
						x="2"
						y="2"
						width="18"
						height="12"
						rx="1.5"
						fill={v.bg}
						stroke={v.solid}
						strokeWidth="1.3"
					/>
					<line x1="2" y1="6" x2="20" y2="6" stroke={v.solid} strokeWidth="1.2" />
					<circle cx="4.5" cy="4" r="0.8" fill={v.solid} />
					<circle cx="7" cy="4" r="0.8" fill={v.solid} />
				</svg>
			);
	}
}
