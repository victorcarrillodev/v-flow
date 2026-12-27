import type { Agent, Approval, Project } from "@vflow/api-client";
import {
	ActionButton,
	FieldLabel,
	type Locale,
	ModalDialog,
	SelectInput,
	TextArea,
	TextInput,
	t,
} from "@vflow/ui";
import { GitMerge, Plus, ShieldAlert } from "lucide-react";

interface CreateTaskModalProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	locale: Locale;
	projects: Project[];
	projectId: string;
	onProjectChange: (id: string) => void;
	agents: Agent[];
	title: string;
	onTitleChange: (v: string) => void;
	agentId: string;
	onAgentChange: (v: string) => void;
	prompt: string;
	onPromptChange: (v: string) => void;
	loading: boolean;
	onSubmit: () => void;
}

export function CreateTaskModal({
	open,
	onOpenChange,
	locale,
	projects,
	projectId,
	onProjectChange,
	agents,
	title,
	onTitleChange,
	agentId,
	onAgentChange,
	prompt,
	onPromptChange,
	loading,
	onSubmit,
}: CreateTaskModalProps) {
	return (
		<ModalDialog
			open={open}
			onOpenChange={onOpenChange}
			icon={<Plus size={15} />}
			title={t(locale, "create_task")}
		>
			<form
				className="flex flex-col gap-3"
				onSubmit={(e) => {
					e.preventDefault();
					if (title.trim() && projectId) onSubmit();
				}}
			>
				{projects.length > 0 && (
					<div className="flex flex-col gap-1">
						<FieldLabel htmlFor="task-project">{t(locale, "active_project")}</FieldLabel>
						<SelectInput
							id="task-project"
							value={projectId}
							onChange={(e) => onProjectChange(e.target.value)}
							className="vf-mono"
						>
							{projects.map((p) => (
								<option key={p.id} value={p.id}>
									{p.name}
								</option>
							))}
						</SelectInput>
					</div>
				)}
				<div className="flex flex-col gap-1">
					<FieldLabel htmlFor="task-title">Title</FieldLabel>
					<TextInput
						id="task-title"
						value={title}
						onChange={(e) => onTitleChange(e.target.value)}
						placeholder="Implement feature..."
					/>
				</div>
				<div className="flex flex-col gap-1">
					<FieldLabel htmlFor="task-agent">Agent</FieldLabel>
					{agents.length > 0 ? (
						<SelectInput
							id="task-agent"
							value={agentId}
							onChange={(e) => onAgentChange(e.target.value)}
							className="vf-mono"
						>
							{agentId && !agents.some((ag) => ag.id === agentId) && (
								<option value={agentId}>{agentId}</option>
							)}
							{agents.map((ag) => (
								<option key={ag.id} value={ag.id}>
									{ag.id} ({ag.name})
								</option>
							))}
						</SelectInput>
					) : (
						<TextInput
							id="task-agent"
							value={agentId}
							onChange={(e) => onAgentChange(e.target.value)}
							className="vf-mono"
						/>
					)}
				</div>
				<div className="flex flex-col gap-1">
					<FieldLabel htmlFor="task-prompt">Prompt</FieldLabel>
					<TextArea
						id="task-prompt"
						rows={4}
						value={prompt}
						onChange={(e) => onPromptChange(e.target.value)}
					/>
				</div>
				<div className="flex justify-end gap-2 pt-2">
					<ActionButton onClick={() => onOpenChange(false)}>{t(locale, "cancel")}</ActionButton>
					<ActionButton
						type="submit"
						variant="primary"
						loading={loading}
						disabled={!title.trim() || !projectId}
					>
						{t(locale, "create")}
					</ActionButton>
				</div>
			</form>
		</ModalDialog>
	);
}

interface IntegrateRunModalProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	locale: Locale;
	mode: "merge" | "cherry_pick" | "patch" | "pr_branch";
	onModeChange: (m: "merge" | "cherry_pick" | "patch" | "pr_branch") => void;
	approvedGates: Approval[];
	approvalId: string;
	onApprovalIdChange: (id: string) => void;
	targetBranch: string;
	onTargetBranchChange: (b: string) => void;
	requestingApproval: boolean;
	onRequestApproval: () => void;
	integrating: boolean;
	onIntegrate: () => void;
}

export function IntegrateRunModal({
	open,
	onOpenChange,
	locale,
	mode,
	onModeChange,
	approvedGates,
	approvalId,
	onApprovalIdChange,
	targetBranch,
	onTargetBranchChange,
	requestingApproval,
	onRequestApproval,
	integrating,
	onIntegrate,
}: IntegrateRunModalProps) {
	return (
		<ModalDialog
			open={open}
			onOpenChange={onOpenChange}
			icon={<GitMerge size={15} />}
			title={t(locale, "integrate")}
		>
			<div className="flex flex-col gap-3 text-[15px]">
				<div className="flex flex-col gap-1">
					<FieldLabel htmlFor="int-mode">Mode</FieldLabel>
					<SelectInput
						id="int-mode"
						value={mode}
						onChange={(e) =>
							onModeChange(e.target.value as "merge" | "cherry_pick" | "patch" | "pr_branch")
						}
						className="vf-mono"
					>
						<option value="merge">merge</option>
						<option value="cherry_pick">cherry_pick</option>
						<option value="patch">patch</option>
						<option value="pr_branch">pr_branch</option>
					</SelectInput>
				</div>

				<div className="flex flex-col gap-1">
					<FieldLabel htmlFor="int-target">Target branch (optional)</FieldLabel>
					<TextInput
						id="int-target"
						value={targetBranch}
						onChange={(e) => onTargetBranchChange(e.target.value)}
						placeholder="main"
						className="vf-mono"
					/>
				</div>

				<div className="flex flex-col gap-1.5">
					<FieldLabel htmlFor="int-approval">Approved integration gate</FieldLabel>
					{approvedGates.length > 0 ? (
						<SelectInput
							id="int-approval"
							value={approvalId}
							onChange={(e) => onApprovalIdChange(e.target.value)}
							className="vf-mono"
						>
							{approvedGates.map((g) => (
								<option key={g.id} value={g.id}>
									{g.id.slice(0, 8)} — {g.reason}
								</option>
							))}
						</SelectInput>
					) : (
						<div
							className="flex flex-col gap-2 rounded-md p-2.5"
							style={{
								background: "var(--vf-approval-bg)",
								border: "1px solid var(--vf-approval-border)",
							}}
						>
							<span>{t(locale, "no_approved_integration")}</span>
							<ActionButton
								variant="amber"
								size="sm"
								icon={<ShieldAlert size={13} aria-hidden="true" />}
								loading={requestingApproval}
								onClick={onRequestApproval}
							>
								{t(locale, "request_integration")}
							</ActionButton>
						</div>
					)}
				</div>

				<div className="flex justify-end gap-2 pt-2">
					<ActionButton onClick={() => onOpenChange(false)}>{t(locale, "cancel")}</ActionButton>
					<ActionButton
						variant="primary"
						disabled={!approvalId.trim()}
						loading={integrating}
						onClick={onIntegrate}
					>
						{t(locale, "integrate")}
					</ActionButton>
				</div>
			</div>
		</ModalDialog>
	);
}
