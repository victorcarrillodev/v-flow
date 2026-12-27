import type { Agent } from "@vflow/api-client";
import {
	ActionButton,
	AgentAdapterIcon,
	FieldLabel,
	IconWell,
	type Locale,
	ModalDialog,
	TextArea,
	TextInput,
	t,
} from "@vflow/ui";
import { Plus } from "lucide-react";

export interface ConfigureAgentModalProps {
	locale: Locale;
	agent: Agent | null;
	binaryPath: string;
	envKey: string;
	envRef: string;
	saving: boolean;
	onClose: () => void;
	onBinaryPathChange: (val: string) => void;
	onEnvKeyChange: (val: string) => void;
	onEnvRefChange: (val: string) => void;
	onDeleteEnvRef: (agentId: string, envVar: string) => void;
	onSave: () => void;
}

export function ConfigureAgentModal({
	locale,
	agent,
	binaryPath,
	envKey,
	envRef,
	saving,
	onClose,
	onBinaryPathChange,
	onEnvKeyChange,
	onEnvRefChange,
	onDeleteEnvRef,
	onSave,
}: ConfigureAgentModalProps) {
	return (
		<ModalDialog
			open={agent !== null}
			onOpenChange={(open) => {
				if (!open) onClose();
			}}
			icon={agent ? <AgentAdapterIcon adapterType={agent.adapter_type} /> : undefined}
			title={`${t(locale, "configure")}: ${agent?.name ?? ""}`}
		>
			<div className="flex flex-col gap-3">
				<div className="flex flex-col gap-1">
					<div className="flex items-center justify-between">
						<FieldLabel htmlFor="agent-bin">binary_path</FieldLabel>
						{agent?.config?.binary_path && (
							<button
								type="button"
								onClick={() => onBinaryPathChange("")}
								className="cursor-pointer text-[13px] hover:underline"
								style={{ color: "var(--vf-accent)" }}
							>
								{t(locale, "clear_override")}
							</button>
						)}
					</div>
					<TextInput
						id="agent-bin"
						value={binaryPath}
						onChange={(e) => onBinaryPathChange(e.target.value)}
						placeholder="/usr/local/bin/claude"
						className="vf-mono"
					/>
				</div>
				{agent?.config && Object.entries(agent.config).some(([k]) => k.startsWith("env:")) && (
					<div className="flex flex-col gap-1 text-sm">
						<FieldLabel>Configured env refs</FieldLabel>
						<ul className="vf-mono flex flex-col gap-1">
							{Object.entries(agent.config)
								.filter(([k]) => k.startsWith("env:"))
								.map(([k, v]) => (
									<li
										key={k}
										className="vf-card flex items-center justify-between gap-2 px-2.5 py-1.5 text-[13px]"
									>
										<span className="truncate">
											{k.slice(4)} = {v}
										</span>
										<ActionButton
											size="sm"
											variant="danger"
											onClick={() => onDeleteEnvRef(agent.id, k.slice(4))}
										>
											{t(locale, "delete")}
										</ActionButton>
									</li>
								))}
						</ul>
					</div>
				)}
				<div className="grid grid-cols-2 gap-2">
					<div className="flex flex-col gap-1">
						<FieldLabel htmlFor="agent-env-key">Env var name</FieldLabel>
						<TextInput
							id="agent-env-key"
							value={envKey}
							onChange={(e) => onEnvKeyChange(e.target.value)}
							placeholder="ANTHROPIC_API_KEY"
							className="vf-mono"
						/>
					</div>
					<div className="flex flex-col gap-1">
						<FieldLabel htmlFor="agent-env-ref">Secret ref</FieldLabel>
						<TextInput
							id="agent-env-ref"
							value={envRef}
							onChange={(e) => onEnvRefChange(e.target.value)}
							placeholder="env://ANTHROPIC_API_KEY"
							className="vf-mono"
						/>
					</div>
				</div>
				<div className="flex justify-end gap-2 pt-2">
					<ActionButton onClick={onClose}>{t(locale, "cancel")}</ActionButton>
					<ActionButton variant="primary" loading={saving} onClick={onSave}>
						{t(locale, "save")}
					</ActionButton>
				</div>
			</div>
		</ModalDialog>
	);
}

export interface AddGenericAgentModalProps {
	locale: Locale;
	open: boolean;
	genId: string;
	genName: string;
	genBin: string;
	genArgs: string;
	genNet: boolean;
	creating: boolean;
	onOpenChange: (open: boolean) => void;
	onGenIdChange: (val: string) => void;
	onGenNameChange: (val: string) => void;
	onGenBinChange: (val: string) => void;
	onGenArgsChange: (val: string) => void;
	onGenNetChange: (val: boolean) => void;
	onCreate: () => void;
}

export function AddGenericAgentModal({
	locale,
	open,
	genId,
	genName,
	genBin,
	genArgs,
	genNet,
	creating,
	onOpenChange,
	onGenIdChange,
	onGenNameChange,
	onGenBinChange,
	onGenArgsChange,
	onGenNetChange,
	onCreate,
}: AddGenericAgentModalProps) {
	return (
		<ModalDialog
			open={open}
			onOpenChange={onOpenChange}
			icon={
				<IconWell tone="accent" size="sm">
					<Plus size={14} />
				</IconWell>
			}
			title={t(locale, "add_generic_agent")}
		>
			<div className="flex flex-col gap-3">
				<div className="flex flex-col gap-1">
					<FieldLabel htmlFor="gen-id">ID</FieldLabel>
					<TextInput
						id="gen-id"
						value={genId}
						onChange={(e) => onGenIdChange(e.target.value)}
						placeholder="my-cli-agent"
						className="vf-mono"
					/>
				</div>
				<div className="flex flex-col gap-1">
					<FieldLabel htmlFor="gen-name">Name</FieldLabel>
					<TextInput
						id="gen-name"
						value={genName}
						onChange={(e) => onGenNameChange(e.target.value)}
						placeholder="My CLI Agent"
					/>
				</div>
				<div className="flex flex-col gap-1">
					<FieldLabel htmlFor="gen-bin">binary_path</FieldLabel>
					<TextInput
						id="gen-bin"
						value={genBin}
						onChange={(e) => onGenBinChange(e.target.value)}
						placeholder="/usr/local/bin/my-agent"
						className="vf-mono"
					/>
				</div>
				<div className="flex flex-col gap-1">
					<FieldLabel htmlFor="gen-args">{t(locale, "arg_template_label")}</FieldLabel>
					<TextArea
						id="gen-args"
						rows={3}
						value={genArgs}
						onChange={(e) => onGenArgsChange(e.target.value)}
						placeholder="{{prompt}}"
						className="vf-mono"
					/>
				</div>
				<label className="flex cursor-pointer items-center gap-2 text-sm">
					<input
						type="checkbox"
						checked={genNet}
						onChange={(e) => onGenNetChange(e.target.checked)}
					/>
					<span>{t(locale, "network_required_label")}</span>
				</label>
				<div className="flex justify-end gap-2 pt-2">
					<ActionButton onClick={() => onOpenChange(false)}>{t(locale, "cancel")}</ActionButton>
					<ActionButton
						variant="primary"
						loading={creating}
						disabled={!genId.trim() || !genName.trim() || !genBin.trim()}
						onClick={onCreate}
					>
						{t(locale, "create")}
					</ActionButton>
				</div>
			</div>
		</ModalDialog>
	);
}
