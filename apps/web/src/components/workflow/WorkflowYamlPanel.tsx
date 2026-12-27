import { ActionButton, type Locale, Panel, TextArea, t } from "@vflow/ui";
import { Code2 } from "lucide-react";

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
