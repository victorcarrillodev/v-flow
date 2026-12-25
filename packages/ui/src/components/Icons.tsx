import {
	Activity,
	AlertOctagon,
	BadgeCheck,
	Ban,
	Bot,
	CheckCircle2,
	CircleDot,
	Flag,
	FlaskConical,
	FolderCode,
	GitBranch,
	GitFork,
	GitMerge,
	Layers,
	LayoutGrid,
	ListTodo,
	type LucideIcon,
	PauseCircle,
	Plug,
	Puzzle,
	Scale,
	Shield,
	ShieldAlert,
	ShieldCheck,
	Sparkles,
	SquareTerminal,
	UserCheck,
	Webhook,
	Wrench,
	XCircle,
	Zap,
} from "lucide-react";
import type { ComponentType, ReactNode } from "react";
import { cn } from "../lib/cn.js";
import {
	AiderMark,
	AntigravityMark,
	ClaudeMark,
	CodexMark,
	CopilotMark,
	CursorMark,
	GeminiMark,
	OpenCodeMark,
	QwenMark,
} from "./ProviderMarks.js";

export type SemanticTone =
	| "accent"
	| "running"
	| "verifying"
	| "approval"
	| "succeeded"
	| "failed"
	| "interrupted"
	| "neutral";

export const TONE_VARS: Record<
	SemanticTone,
	{ solid: string; fg: string; bg: string; border: string; on: string; glow: string }
> = {
	accent: {
		solid: "var(--vf-accent)",
		fg: "var(--vf-accent-fg)",
		bg: "var(--vf-accent-bg)",
		border: "var(--vf-accent-border)",
		on: "var(--vf-accent-on)",
		glow: "var(--vf-accent-glow)",
	},
	running: {
		solid: "var(--vf-running)",
		fg: "var(--vf-running-fg)",
		bg: "var(--vf-running-bg)",
		border: "var(--vf-running-border)",
		on: "var(--vf-running-on)",
		glow: "var(--vf-running-glow)",
	},
	verifying: {
		solid: "var(--vf-verifying)",
		fg: "var(--vf-verifying-fg)",
		bg: "var(--vf-verifying-bg)",
		border: "var(--vf-verifying-border)",
		on: "var(--vf-verifying-on)",
		glow: "var(--vf-verifying-glow)",
	},
	approval: {
		solid: "var(--vf-approval)",
		fg: "var(--vf-approval-fg)",
		bg: "var(--vf-approval-bg)",
		border: "var(--vf-approval-border)",
		on: "var(--vf-approval-on)",
		glow: "var(--vf-approval-glow)",
	},
	succeeded: {
		solid: "var(--vf-succeeded)",
		fg: "var(--vf-succeeded-fg)",
		bg: "var(--vf-succeeded-bg)",
		border: "var(--vf-succeeded-border)",
		on: "var(--vf-succeeded-on)",
		glow: "var(--vf-succeeded-glow)",
	},
	failed: {
		solid: "var(--vf-failed)",
		fg: "var(--vf-failed-fg)",
		bg: "var(--vf-failed-bg)",
		border: "var(--vf-failed-border)",
		on: "var(--vf-failed-on)",
		glow: "var(--vf-failed-glow)",
	},
	interrupted: {
		solid: "var(--vf-interrupted)",
		fg: "var(--vf-interrupted-fg)",
		bg: "var(--vf-interrupted-bg)",
		border: "var(--vf-interrupted-border)",
		on: "var(--vf-interrupted-on)",
		glow: "var(--vf-interrupted-glow)",
	},
	neutral: {
		solid: "var(--vf-neutral)",
		fg: "var(--vf-neutral-fg)",
		bg: "var(--vf-neutral-bg)",
		border: "var(--vf-neutral-border)",
		on: "var(--vf-neutral-on)",
		glow: "var(--vf-neutral-glow)",
	},
};

const WELL_SIZES = {
	xs: "h-5 w-5 rounded-[4px]",
	sm: "h-6 w-6 rounded-[5px]",
	md: "h-8 w-8 rounded-[7px]",
	lg: "h-10 w-10 rounded-[9px]",
} as const;

export function IconWell({
	tone = "neutral",
	size = "md",
	children,
	className,
}: {
	tone?: SemanticTone;
	size?: keyof typeof WELL_SIZES;
	children: ReactNode;
	className?: string;
}) {
	const v = TONE_VARS[tone];
	return (
		<span
			aria-hidden="true"
			className={cn(
				"inline-flex shrink-0 items-center justify-center",
				WELL_SIZES[size],
				className,
			)}
			style={{
				background: v.bg,
				color: v.fg,
				border: `1px solid ${v.border}`,
			}}
		>
			{children}
		</span>
	);
}

const STATUS_META: Record<string, { tone: SemanticTone; icon: LucideIcon; pulse?: boolean }> = {
	running: { tone: "running", icon: Activity, pulse: true },
	verifying: { tone: "verifying", icon: ShieldCheck, pulse: true },
	needs_approval: { tone: "approval", icon: ShieldAlert },
	pending: { tone: "approval", icon: ShieldAlert },
	partial: { tone: "approval", icon: AlertOctagon },
	dirty: { tone: "approval", icon: AlertOctagon },
	succeeded: { tone: "succeeded", icon: CheckCircle2 },
	trusted: { tone: "succeeded", icon: ShieldCheck },
	approved: { tone: "succeeded", icon: CheckCircle2 },
	passed: { tone: "succeeded", icon: CheckCircle2 },
	healthy: { tone: "succeeded", icon: CheckCircle2 },
	clean: { tone: "succeeded", icon: CheckCircle2 },
	allow: { tone: "succeeded", icon: CheckCircle2 },
	ok: { tone: "succeeded", icon: CheckCircle2 },
	failed: { tone: "failed", icon: XCircle },
	quarantined: { tone: "failed", icon: ShieldAlert },
	rejected: { tone: "failed", icon: XCircle },
	unhealthy: { tone: "failed", icon: XCircle },
	deny: { tone: "failed", icon: Ban },
	interrupted: { tone: "interrupted", icon: AlertOctagon },
	blocked: { tone: "interrupted", icon: Ban },
	paused: { tone: "interrupted", icon: PauseCircle },
	cancelled: { tone: "interrupted", icon: Ban },
	degraded: { tone: "interrupted", icon: AlertOctagon },
	unavailable: { tone: "interrupted", icon: Ban },
	draft: { tone: "neutral", icon: CircleDot },
	planned: { tone: "accent", icon: CircleDot },
	ready: { tone: "accent", icon: CircleDot },
	supervised: { tone: "verifying", icon: Shield },
	manual: { tone: "neutral", icon: Shield },
	auto_limited: { tone: "approval", icon: Shield },
};

export function getStatusMeta(status: string): {
	tone: SemanticTone;
	icon: LucideIcon;
	pulse?: boolean;
} {
	return STATUS_META[status] ?? { tone: "neutral", icon: CircleDot };
}

export function StatusIcon({ status, size = 12 }: { status: string; size?: number }) {
	const Icon = getStatusMeta(status).icon;
	return <Icon size={size} aria-hidden="true" className="shrink-0" />;
}

const WORKFLOW_NODE_META: Record<string, { icon: LucideIcon; tone: SemanticTone }> = {
	trigger: { icon: Zap, tone: "running" },
	agent: { icon: Bot, tone: "accent" },
	task: { icon: ListTodo, tone: "running" },
	condition: { icon: GitFork, tone: "approval" },
	parallel_merge: { icon: GitMerge, tone: "verifying" },
	capability_resolver: { icon: Layers, tone: "verifying" },
	approval: { icon: UserCheck, tone: "approval" },
	verification: { icon: BadgeCheck, tone: "succeeded" },
	git_operation: { icon: GitBranch, tone: "interrupted" },
	end: { icon: Flag, tone: "succeeded" },
};

export function getWorkflowNodeTone(type: string): SemanticTone {
	return WORKFLOW_NODE_META[type]?.tone ?? "accent";
}

export function WorkflowNodeIcon({ type, size = 14 }: { type: string; size?: number }) {
	const Icon = WORKFLOW_NODE_META[type]?.icon ?? CircleDot;
	return <Icon size={size} aria-hidden="true" className="shrink-0" />;
}

const CAPABILITY_META: Record<string, { icon: LucideIcon; tone: SemanticTone }> = {
	all: { icon: LayoutGrid, tone: "neutral" },
	skill: { icon: Sparkles, tone: "accent" },
	project_skill: { icon: FolderCode, tone: "running" },
	hook: { icon: Webhook, tone: "verifying" },
	mcp: { icon: Plug, tone: "succeeded" },
	rule: { icon: Scale, tone: "approval" },
	tool: { icon: Wrench, tone: "interrupted" },
	extension: { icon: Puzzle, tone: "verifying" },
};

export function getCapabilityCategoryTone(category: string): SemanticTone {
	return CAPABILITY_META[category]?.tone ?? "neutral";
}

export function CapabilityCategoryIcon({
	category,
	size = 13,
}: {
	category: string;
	size?: number;
}) {
	const Icon = CAPABILITY_META[category]?.icon ?? Layers;
	return <Icon size={size} aria-hidden="true" className="shrink-0" />;
}

const AGENT_ADAPTER_ICONS: Record<
	string,
	ComponentType<{ size?: number; "aria-hidden"?: boolean; className?: string }>
> = {
	claude: ClaudeMark,
	codex: CodexMark,
	gemini: GeminiMark,
	opencode: OpenCodeMark,
	antigravity: AntigravityMark,
	aider: AiderMark,
	cursor: CursorMark,
	copilot: CopilotMark,
	qwen: QwenMark,
	"generic-cli": SquareTerminal,
	mock: FlaskConical,
};

export function AgentAdapterIcon({
	adapterType,
	size = 15,
}: {
	adapterType: string;
	size?: number;
}) {
	const Icon = AGENT_ADAPTER_ICONS[adapterType] ?? Bot;
	return <Icon size={size} aria-hidden={true} className="shrink-0" />;
}
