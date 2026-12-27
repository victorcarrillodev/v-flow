import type { Agent } from "@vflow/api-client";
import { SelectInput, TextArea, TextInput, type TONE_VARS } from "@vflow/ui";
import type { NodeType } from "@vflow/workflow-schema";

export const CONFIG_FIELD_LABELS: Record<string, { en: string; es: string }> = {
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

export const EDGE_PRESETS: Array<{ value: string; tone: keyof typeof TONE_VARS }> = [
	{ value: "passed", tone: "succeeded" },
	{ value: "approved", tone: "succeeded" },
	{ value: "true", tone: "succeeded" },
	{ value: "false", tone: "failed" },
];

export const CONFIG_SELECT_OPTIONS: Partial<Record<NodeType, Record<string, readonly string[]>>> = {
	git_operation: { operation: ["create_worktree", "capture_diff", "integrate"] },
	trigger: { event: ["manual", "webhook", "schedule", "git_push"] },
	verification: {
		levels: [
			"static",
			"static,unit",
			"static,unit,integration",
			"static,unit,integration,diff_review",
		],
	},
	approval: { risk: ["low", "medium", "high", "critical"] },
	capability_resolver: { scope: ["project", "global", "session"] },
};

export function renderConfigControl({
	nodeId,
	nodeType,
	fieldKey,
	value,
	agents,
	onChange,
}: {
	nodeId: string;
	nodeType: NodeType;
	fieldKey: string;
	value: string;
	agents: Agent[];
	onChange: (nodeId: string, key: string, val: string) => void;
}) {
	if (nodeType === "agent" && fieldKey === "agent_id" && agents.length > 0) {
		const hasAgentOption = agents.some((ag) => ag.id === value);
		return (
			<SelectInput
				id={`node-cfg-${fieldKey}`}
				value={value}
				className="vf-mono w-full"
				onChange={(e) => onChange(nodeId, fieldKey, e.target.value)}
			>
				{!value && (
					<option value="" disabled>
						Select agent...
					</option>
				)}
				{value && !hasAgentOption && <option value={value}>{value} (unregistered)</option>}
				{agents.map((ag) => (
					<option key={ag.id} value={ag.id}>
						{ag.id} ({ag.name})
					</option>
				))}
			</SelectInput>
		);
	}
	const options = CONFIG_SELECT_OPTIONS[nodeType]?.[fieldKey];
	if (options) {
		return (
			<SelectInput
				id={`node-cfg-${fieldKey}`}
				value={value}
				className="vf-mono w-full"
				onChange={(e) => onChange(nodeId, fieldKey, e.target.value)}
			>
				{value && !options.includes(value) && <option value={value}>{value}</option>}
				{options.map((opt) => (
					<option key={opt} value={opt}>
						{opt}
					</option>
				))}
			</SelectInput>
		);
	}
	if (fieldKey === "prompt" || fieldKey === "reason") {
		return (
			<TextArea
				id={`node-cfg-${fieldKey}`}
				value={value}
				rows={3}
				className="vf-mono"
				onChange={(e) => onChange(nodeId, fieldKey, e.target.value)}
			/>
		);
	}
	return (
		<TextInput
			id={`node-cfg-${fieldKey}`}
			value={value}
			className="vf-mono"
			onChange={(e) => onChange(nodeId, fieldKey, e.target.value)}
		/>
	);
}
