import { Columns2, FileCode2, FileDiff, Rows3, Terminal } from "lucide-react";
import { useMemo, useState } from "react";

export interface DiffFileEntry {
	path: string;
	status: string;
	additions: number;
	deletions: number;
}

interface ParsedDiffLine {
	kind: "meta" | "hunk" | "add" | "del" | "context";
	text: string;
	oldNum?: number;
	newNum?: number;
}

function parsePatchLines(patch: string): ParsedDiffLine[] {
	const raw = patch.split("\n");
	const out: ParsedDiffLine[] = [];
	let oldLine = 0;
	let newLine = 0;
	for (const line of raw) {
		if (line.startsWith("@@")) {
			const match = /@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/.exec(line);
			if (match) {
				oldLine = Number(match[1]);
				newLine = Number(match[2]);
			}
			out.push({ kind: "hunk", text: line });
		} else if (
			line.startsWith("diff --git") ||
			line.startsWith("index ") ||
			line.startsWith("new file ") ||
			line.startsWith("--- ") ||
			line.startsWith("+++ ")
		) {
			out.push({ kind: "meta", text: line });
		} else if (line.startsWith("+")) {
			out.push({ kind: "add", text: line, newNum: newLine++ });
		} else if (line.startsWith("-")) {
			out.push({ kind: "del", text: line, oldNum: oldLine++ });
		} else {
			out.push({ kind: "context", text: line, oldNum: oldLine++, newNum: newLine++ });
		}
	}
	return out;
}

function filterPatchByFile(patch: string, filePath: string): string {
	if (!filePath) return patch;
	const sections = patch.split(/(?=^diff --git )/m);
	const matched = sections.filter(
		(sec) => sec.includes(`b/${filePath}`) || sec.includes(`a/${filePath}`),
	);
	return matched.length > 0 ? matched.join("\n") : patch;
}

function alignSideBySide(
	lines: ParsedDiffLine[],
): Array<{ left?: ParsedDiffLine; right?: ParsedDiffLine }> {
	const rows: Array<{ left?: ParsedDiffLine; right?: ParsedDiffLine }> = [];
	let i = 0;
	while (i < lines.length) {
		const cur = lines[i];
		if (!cur) {
			i++;
			continue;
		}
		if (cur.kind === "del") {
			const dels: ParsedDiffLine[] = [];
			const adds: ParsedDiffLine[] = [];
			while (i < lines.length && lines[i]?.kind === "del") {
				const item = lines[i];
				if (item) dels.push(item);
				i++;
			}
			while (i < lines.length && lines[i]?.kind === "add") {
				const item = lines[i];
				if (item) adds.push(item);
				i++;
			}
			const count = Math.max(dels.length, adds.length);
			for (let k = 0; k < count; k++) {
				rows.push({ left: dels[k], right: adds[k] });
			}
			continue;
		}
		if (cur.kind === "add") {
			rows.push({ right: cur });
		} else {
			rows.push({ left: cur, right: cur });
		}
		i++;
	}
	return rows;
}

export function DiffViewer({
	patch,
	files,
	unifiedLabel = "Unified",
	sideBySideLabel = "Side-by-side",
	emptyLabel = "No diff captured yet.",
	noFilesLabel = "No files",
}: {
	patch: string;
	files: DiffFileEntry[];
	unifiedLabel?: string;
	sideBySideLabel?: string;
	emptyLabel?: string;
	noFilesLabel?: string;
}) {
	const [mode, setMode] = useState<"unified" | "split">("unified");
	const [selectedFile, setSelectedFile] = useState<string>("");

	const activePatch = useMemo(() => filterPatchByFile(patch, selectedFile), [patch, selectedFile]);
	const parsed = useMemo(() => (activePatch ? parsePatchLines(activePatch) : []), [activePatch]);
	const splitRows = useMemo(
		() => (mode === "split" ? alignSideBySide(parsed) : []),
		[mode, parsed],
	);

	const rowBg = (kind?: ParsedDiffLine["kind"]) =>
		kind === "add"
			? "var(--vf-diff-add-bg)"
			: kind === "del"
				? "var(--vf-diff-del-bg)"
				: kind === "hunk"
					? "var(--vf-accent-bg)"
					: "transparent";

	const rowFg = (kind?: ParsedDiffLine["kind"]) =>
		kind === "add"
			? "var(--vf-succeeded-fg)"
			: kind === "del"
				? "var(--vf-failed-fg)"
				: kind === "hunk"
					? "var(--vf-accent-fg)"
					: kind === "meta"
						? "var(--vf-text-muted)"
						: "var(--vf-text)";

	return (
		<div
			className="flex flex-col overflow-hidden rounded-md"
			style={{ border: "1px solid var(--vf-border)" }}
		>
			<div
				className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs"
				style={{
					background: "var(--vf-surface-elevated)",
					borderBottom: "1px solid var(--vf-border)",
				}}
			>
				<span className="vf-mono vf-tabular flex items-center gap-2">
					<FileDiff size={14} aria-hidden="true" style={{ color: "var(--vf-accent)" }} />
					<span>
						{files.length} file(s) changed{selectedFile ? ` — ${selectedFile}` : ""}
					</span>
				</span>
				<div
					className="inline-flex gap-1 rounded-md p-0.5"
					style={{
						background: "var(--vf-surface-sunken)",
						border: "1px solid var(--vf-border)",
					}}
				>
					<button
						type="button"
						onClick={() => setMode("unified")}
						className="vf-btn px-2 py-1 text-[11px]"
						style={{
							background: mode === "unified" ? "var(--vf-accent)" : "transparent",
							color: mode === "unified" ? "var(--vf-accent-on)" : "var(--vf-text-muted)",
						}}
					>
						<Rows3 size={12} aria-hidden="true" />
						<span>{unifiedLabel}</span>
					</button>
					<button
						type="button"
						onClick={() => setMode("split")}
						className="vf-btn px-2 py-1 text-[11px]"
						style={{
							background: mode === "split" ? "var(--vf-accent)" : "transparent",
							color: mode === "split" ? "var(--vf-accent-on)" : "var(--vf-text-muted)",
						}}
					>
						<Columns2 size={12} aria-hidden="true" />
						<span>{sideBySideLabel}</span>
					</button>
				</div>
			</div>

			<div className="grid min-h-40 grid-cols-1 md:grid-cols-[228px_1fr]">
				<aside
					className="vf-mono overflow-auto p-2 text-xs"
					style={{
						background: "var(--vf-surface)",
						borderRight: "1px solid var(--vf-border)",
					}}
				>
					{files.length === 0 ? (
						<div className="p-2 text-[11px]" style={{ color: "var(--vf-text-muted)" }}>
							{noFilesLabel}
						</div>
					) : (
						<>
							{selectedFile && (
								<button
									type="button"
									onClick={() => setSelectedFile("")}
									className="mb-1.5 w-full cursor-pointer rounded px-2 py-1 text-left text-[11px] hover:opacity-80"
									style={{ color: "var(--vf-accent-fg)", background: "var(--vf-accent-bg)" }}
								>
									Show all files
								</button>
							)}
							{files.map((f) => {
								const active = selectedFile === f.path;
								return (
									<button
										type="button"
										key={f.path}
										onClick={() => setSelectedFile(active ? "" : f.path)}
										className="flex w-full cursor-pointer items-center justify-between gap-2 rounded px-2 py-1.5 text-left transition-colors"
										style={{
											background: active ? "var(--vf-accent-bg)" : "transparent",
											color: active ? "var(--vf-accent-fg)" : "var(--vf-text)",
										}}
									>
										<span className="flex min-w-0 items-center gap-1.5">
											<FileCode2 size={12} aria-hidden="true" className="shrink-0 opacity-75" />
											<span className="truncate">{f.path}</span>
										</span>
										<span className="vf-tabular shrink-0 text-[10.5px]">
											<span style={{ color: "var(--vf-succeeded-fg)" }}>+{f.additions}</span>{" "}
											<span style={{ color: "var(--vf-failed-fg)" }}>-{f.deletions}</span>
										</span>
									</button>
								);
							})}
						</>
					)}
				</aside>

				<div
					className="vf-mono overflow-auto text-xs"
					style={{ background: "var(--vf-console-bg)" }}
				>
					{!patch ? (
						<div className="p-4 text-[11.5px]" style={{ color: "var(--vf-text-muted)" }}>
							{emptyLabel}
						</div>
					) : mode === "unified" ? (
						<pre className="m-0 py-1">
							{parsed.map((line, i) => (
								<div
									key={`u-${line.oldNum ?? "x"}-${line.newNum ?? "x"}-${i}`}
									className="flex gap-2 px-2 py-0.5 leading-relaxed"
									style={{ background: rowBg(line.kind), color: rowFg(line.kind) }}
								>
									<span className="vf-tabular w-8 shrink-0 text-right opacity-45 select-none">
										{line.oldNum ?? ""}
									</span>
									<span className="vf-tabular w-8 shrink-0 text-right opacity-45 select-none">
										{line.newNum ?? ""}
									</span>
									<span className="whitespace-pre">{line.text}</span>
								</div>
							))}
						</pre>
					) : (
						<div className="min-w-[640px]">
							{splitRows.map((row, i) => (
								<div
									key={`s-${row.left?.oldNum ?? "x"}-${row.right?.newNum ?? "x"}-${i}`}
									className="grid grid-cols-2"
									style={{ borderBottom: "1px solid var(--vf-border-subtle)" }}
								>
									<div
										className="flex gap-2 overflow-hidden px-2 py-0.5"
										style={{
											background: rowBg(row.left?.kind),
											color: rowFg(row.left?.kind),
											borderRight: "1px solid var(--vf-border)",
										}}
									>
										<span className="vf-tabular w-7 shrink-0 text-right opacity-45 select-none">
											{row.left?.oldNum ?? ""}
										</span>
										<span className="whitespace-pre">{row.left?.text ?? ""}</span>
									</div>
									<div
										className="flex gap-2 overflow-hidden px-2 py-0.5"
										style={{
											background: rowBg(row.right?.kind),
											color: rowFg(row.right?.kind),
										}}
									>
										<span className="vf-tabular w-7 shrink-0 text-right opacity-45 select-none">
											{row.right?.newNum ?? ""}
										</span>
										<span className="whitespace-pre">{row.right?.text ?? ""}</span>
									</div>
								</div>
							))}
						</div>
					)}
				</div>
			</div>
		</div>
	);
}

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
				className="flex items-center justify-between px-3 py-1.5 text-[11px]"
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
				className="vf-mono m-0 max-h-80 overflow-auto p-3 text-xs leading-relaxed"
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
