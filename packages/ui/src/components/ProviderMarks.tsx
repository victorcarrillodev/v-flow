import type { SVGProps } from "react";

interface MarkProps extends SVGProps<SVGSVGElement> {
	size?: number;
}

/** Claude sunburst / asterisk emblem (100% offline vector). */
export function ClaudeMark({ size = 15, ...props }: MarkProps) {
	return (
		<svg
			width={size}
			height={size}
			viewBox="0 0 24 24"
			fill="currentColor"
			aria-hidden="true"
			className="shrink-0"
			{...props}
		>
			<path d="M12 2.2c.6 0 1.05.45 1.1 1.05l.48 5.2 4.02-3.32a1.1 1.1 0 0 1 1.54.16c.38.47.32 1.16-.15 1.55l-4.08 3.37 5.24.48a1.1 1.1 0 0 1 0 2.18l-5.24.48 4.08 3.37a1.1 1.1 0 0 1-.16 1.54 1.1 1.1 0 0 1-1.39.01l-4.02-3.32-.48 5.2a1.1 1.1 0 0 1-2.18 0l-.48-5.2-4.02 3.32a1.1 1.1 0 0 1-1.54-.16 1.1 1.1 0 0 1 .15-1.55l4.08-3.37-5.24-.48a1.1 1.1 0 0 1 0-2.18l5.24-.48-4.08-3.37a1.1 1.1 0 0 1 .16-1.54 1.1 1.1 0 0 1 1.39-.01l4.02 3.32.48-5.2c.05-.6.5-1.05 1.1-1.05Z" />
		</svg>
	);
}

/** OpenAI / Codex hexagonal knot mark (100% offline vector). */
export function CodexMark({ size = 15, ...props }: MarkProps) {
	return (
		<svg
			width={size}
			height={size}
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.9"
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden="true"
			className="shrink-0"
			{...props}
		>
			<path d="M12 3.2a4.4 4.4 0 0 1 3.8 2.2l3.1 5.4a4.4 4.4 0 0 1-1.6 6l-5.4 3.1a4.4 4.4 0 0 1-6-1.6l-1.5-2.6" />
			<path d="M12 20.8a4.4 4.4 0 0 1-3.8-2.2l-3.1-5.4a4.4 4.4 0 0 1 1.6-6l5.4-3.1a4.4 4.4 0 0 1 6 1.6l1.5 2.6" />
			<polygon points="12,8.6 15,10.3 15,13.7 12,15.4 9,13.7 9,10.3" />
		</svg>
	);
}

/** Google Gemini four-point star mark (100% offline vector). */
export function GeminiMark({ size = 15, ...props }: MarkProps) {
	return (
		<svg
			width={size}
			height={size}
			viewBox="0 0 24 24"
			fill="currentColor"
			aria-hidden="true"
			className="shrink-0"
			{...props}
		>
			<path d="M12 2c.25 5.4 4.6 9.75 10 10-5.4.25-9.75 4.6-10 10-.25-5.4-4.6-9.75-10-10 5.4-.25 9.75-4.6 10-10Z" />
		</svg>
	);
}

/** OpenCode framed square glyph mark (100% offline vector). */
export function OpenCodeMark({ size = 15, ...props }: MarkProps) {
	return (
		<svg
			width={size}
			height={size}
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="2.4"
			strokeLinecap="square"
			strokeLinejoin="miter"
			aria-hidden="true"
			className="shrink-0"
			{...props}
		>
			<rect x="4" y="4" width="16" height="16" />
			<rect x="9" y="9" width="6" height="6" fill="currentColor" stroke="none" />
		</svg>
	);
}

/** Antigravity orbital A-chevron mark (100% offline vector). */
export function AntigravityMark({ size = 15, ...props }: MarkProps) {
	return (
		<svg
			width={size}
			height={size}
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="2.2"
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden="true"
			className="shrink-0"
			{...props}
		>
			<path d="M5 19 12 4l7 15" />
			<path d="M8.5 14.5c2.2-1.8 4.8-1.8 7 0" />
			<circle cx="12" cy="4" r="1.2" fill="currentColor" stroke="none" />
		</svg>
	);
}

/** Aider pair-coding slash-brackets mark (100% offline vector). */
export function AiderMark({ size = 15, ...props }: MarkProps) {
	return (
		<svg
			width={size}
			height={size}
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="2.1"
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden="true"
			className="shrink-0"
			{...props}
		>
			<path d="M6.5 6.5 3.5 12l3 5.5" />
			<path d="M17.5 6.5 20.5 12l-3 5.5" />
			<path d="m13.5 6.5-3 11" />
		</svg>
	);
}

/** Cursor geometric cube-arrow mark (100% offline vector). */
export function CursorMark({ size = 15, ...props }: MarkProps) {
	return (
		<svg
			width={size}
			height={size}
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.9"
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden="true"
			className="shrink-0"
			{...props}
		>
			<polygon points="12,2.5 20.2,7.2 20.2,16.8 12,21.5 3.8,16.8 3.8,7.2" />
			<path d="M12 12 20.2 7.2" />
			<path d="M12 12v9.5" />
			<path d="M12 12 3.8 7.2" />
			<polygon points="12,12 16.5,14.6 12,17.2" fill="currentColor" stroke="none" />
		</svg>
	);
}

/** GitHub Copilot visor mark (100% offline vector). */
export function CopilotMark({ size = 15, ...props }: MarkProps) {
	return (
		<svg
			width={size}
			height={size}
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="1.9"
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden="true"
			className="shrink-0"
			{...props}
		>
			<path d="M5 10.5C5 6.8 8 4.5 12 4.5s7 2.3 7 6v4.8c0 2.2-1.8 4-4 4H9c-2.2 0-4-1.8-4-4v-4.8Z" />
			<path d="M3 11.5h2M19 11.5h2" />
			<rect x="8.5" y="10.2" width="2.4" height="3.2" rx="1" fill="currentColor" stroke="none" />
			<rect x="13.1" y="10.2" width="2.4" height="3.2" rx="1" fill="currentColor" stroke="none" />
		</svg>
	);
}

/** Qwen faceted diamond-Q mark (100% offline vector). */
export function QwenMark({ size = 15, ...props }: MarkProps) {
	return (
		<svg
			width={size}
			height={size}
			viewBox="0 0 24 24"
			fill="none"
			stroke="currentColor"
			strokeWidth="2"
			strokeLinecap="round"
			strokeLinejoin="round"
			aria-hidden="true"
			className="shrink-0"
			{...props}
		>
			<polygon points="12,3 20,8 20,16 12,21 4,16 4,8" />
			<circle cx="12" cy="11.5" r="3" />
			<path d="m14.2 13.7 3.3 3.3" />
		</svg>
	);
}
