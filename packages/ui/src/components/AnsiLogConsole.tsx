import { Terminal } from "lucide-react";

interface AnsiSpan {
	text: string;
	color?: string;
	bold?: boolean;
}

const ANSI_COLOR_MAP: Record<number, string> = {
	30: "var(--vf-text-muted)",
	31: "var(--vf-failed-fg)",
	32: "var(--vf-succeeded-fg)",
	33: "var(--vf-approval-fg)",
	34: "var(--vf-running-fg)",
	35: "var(--vf-verifying-fg)",
	36: "var(--vf-accent-fg)",
	37: "var(--vf-console-fg)",
	90: "var(--vf-text-muted)",
	91: "var(--vf-failed-fg)",
	92: "var(--vf-succeeded-fg)",
	93: "var(--vf-approval-fg)",
	94: "var(--vf-running-fg)",
	95: "var(--vf-verifying-fg)",
	96: "var(--vf-accent-fg)",
	97: "var(--vf-text)",
};

export function parseAnsiLine(input: string): AnsiSpan[] {
	const spans: AnsiSpan[] = [];
	const esc = String.fromCharCode(0x1b);
	let i = 0;
	let buf = "";
	let color: string | undefined;
	let bold = false;

	const flush = () => {
		if (buf.length > 0) {
			spans.push({ text: buf, color, bold });
			buf = "";
		}
	};

	while (i < input.length) {
		if (input[i] === esc && input[i + 1] === "[") {
			flush();
			let j = i + 2;
			while (j < input.length) {
				const code = input.charCodeAt(j);
				const isParam = (code >= 0x30 && code <= 0x39) || code === 0x3b || code === 0x3f;
				if (!isParam) break;
				j++;
			}
			const finalChar = input[j];
			if (finalChar === "m") {
				const params = input
					.slice(i + 2, j)
					.split(";")
					.map((p) => Number.parseInt(p || "0", 10));
				for (const code of params) {
					if (code === 0) {
						color = undefined;
						bold = false;
					} else if (code === 1) {
						bold = true;
					} else if (code in ANSI_COLOR_MAP) {
						color = ANSI_COLOR_MAP[code];
					}
				}
			}
			i = j < input.length ? j + 1 : input.length;
			continue;
		}
		buf += input[i] ?? "";
		i++;
	}
	flush();
	return spans;
}

export function AnsiLogConsole({
	lines,
	waitingLabel = "Waiting for live output...",
}: {
	lines: string[];
	waitingLabel?: string;
}) {
	return (
		<div
			className="overflow-hidden rounded-md"
			style={{ border: "1px solid var(--vf-border)", background: "var(--vf-console-bg)" }}
		>
			<div
				className="flex items-center justify-between px-3 py-1.5 text-xs"
				style={{
					background: "var(--vf-surface-elevated)",
					borderBottom: "1px solid var(--vf-border)",
					color: "var(--vf-text-muted)",
				}}
			>
				<span className="vf-mono flex items-center gap-1.5">
					<Terminal size={12} aria-hidden="true" style={{ color: "var(--vf-accent)" }} />
					<span>stdout / events</span>
				</span>
				<span className="vf-mono vf-tabular">{lines.length} lines</span>
			</div>
			<pre
				className="vf-mono m-0 max-h-80 overflow-auto p-3 text-[13px] leading-relaxed"
				style={{ color: "var(--vf-console-fg)" }}
			>
				{lines.length === 0
					? waitingLabel
					: lines.map((line, idx) => (
							<div key={`log-${idx}-${line.slice(0, 16)}`}>
								{parseAnsiLine(line).map((span, sIdx) => (
									<span
										key={`sp-${sIdx}`}
										style={{
											color: span.color,
											fontWeight: span.bold ? 600 : 400,
										}}
									>
										{span.text}
									</span>
								))}
							</div>
						))}
			</pre>
		</div>
	);
}
