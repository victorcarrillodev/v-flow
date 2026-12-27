import { Columns2, FileCode2, FileDiff, Rows3 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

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

const META_PREFIXES = [
	"diff --git",
	"index ",
	"new file ",
	"deleted file ",
	"old mode ",
	"new mode ",
	"similarity index ",
	"rename from ",
	"rename to ",
	"copy from ",
	"copy to ",
	"--- ",
	"+++ ",
	"\\ No newline at end of file",
];

function isMetaLine(line: string): boolean {
	return META_PREFIXES.some((prefix) => line.startsWith(prefix));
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
		} else if (isMetaLine(line)) {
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
	const headerA = ` a/${filePath} `;
	const headerB = ` b/${filePath}`;
	const matched = sections.filter((sec) => {
		const firstLine = sec.split("\n", 1)[0] ?? "";
		return (
			firstLine.endsWith(headerB) ||
			firstLine.includes(headerA) ||
			sec.includes(`\n--- a/${filePath}\n`) ||
			sec.includes(`\n+++ b/${filePath}\n`)
		);
	});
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

	useEffect(() => {
		if (selectedFile && !files.some((f) => f.path === selectedFile)) {
			setSelectedFile("");
		}
	}, [files, selectedFile]);

	const activeSelectedFile = useMemo(
		() => (files.some((f) => f.path === selectedFile) ? selectedFile : ""),
		[files, selectedFile],
	);

	const activePatch = useMemo(
		() => filterPatchByFile(patch, activeSelectedFile),
		[patch, activeSelectedFile],
	);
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
				className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-[13.5px]"
				style={{
					background: "var(--vf-surface-elevated)",
					borderBottom: "1px solid var(--vf-border)",
				}}
			>
				<span className="vf-mono vf-tabular flex items-center gap-2">
					<FileDiff size={14} aria-hidden="true" style={{ color: "var(--vf-accent)" }} />
					<span>
						{files.length} file(s) changed{activeSelectedFile ? ` — ${activeSelectedFile}` : ""}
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
						className="vf-btn px-2.5 py-1 text-xs"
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
						className="vf-btn px-2.5 py-1 text-xs"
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
					className="vf-mono overflow-auto p-2 text-[13px]"
					style={{
						background: "var(--vf-surface)",
						borderRight: "1px solid var(--vf-border)",
					}}
				>
					{files.length === 0 ? (
						<div className="p-2 text-xs" style={{ color: "var(--vf-text-muted)" }}>
							{noFilesLabel}
						</div>
					) : (
						<>
							{activeSelectedFile && (
								<button
									type="button"
									onClick={() => setSelectedFile("")}
									className="mb-1.5 w-full cursor-pointer rounded px-2 py-1 text-left text-xs hover:opacity-80"
									style={{ color: "var(--vf-accent-fg)", background: "var(--vf-accent-bg)" }}
								>
									Show all files
								</button>
							)}
							{files.map((f) => {
								const active = activeSelectedFile === f.path;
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
										<span className="vf-tabular shrink-0 text-xs">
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
					className="vf-mono overflow-auto text-[13px]"
					style={{ background: "var(--vf-console-bg)" }}
				>
					{!patch ? (
						<div className="p-4 text-[13px]" style={{ color: "var(--vf-text-muted)" }}>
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
