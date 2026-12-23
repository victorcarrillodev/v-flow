import { useMemo, useState } from "react";
import { ActionButton } from "./Primitives.js";

export interface DiffViewerProps {
	patch: string;
	files?: Array<{ path: string; status: string; additions: number; deletions: number }>;
	unifiedLabel?: string;
	sideBySideLabel?: string;
}

export function DiffViewer({
	patch,
	files = [],
	unifiedLabel = "Unified",
	sideBySideLabel = "Side-by-side",
}: DiffViewerProps) {
	const [mode, setMode] = useState<"unified" | "side">("unified");
	const lines = useMemo(() => (patch ? patch.split("\n") : []), [patch]);

	return (
		<div
			className="rounded-md"
			style={{ border: "1px solid var(--vf-border)", background: "var(--vf-bg)" }}
		>
			<div
				className="flex items-center justify-between px-3 py-2"
				style={{ borderBottom: "1px solid var(--vf-border)", background: "var(--vf-surface)" }}
			>
				<span className="vf-mono text-xs">{files.length} file(s) changed</span>
				<div className="flex gap-1.5">
					<ActionButton
						variant={mode === "unified" ? "primary" : "default"}
						onClick={() => setMode("unified")}
					>
						{unifiedLabel}
					</ActionButton>
					<ActionButton
						variant={mode === "side" ? "primary" : "default"}
						onClick={() => setMode("side")}
					>
						{sideBySideLabel}
					</ActionButton>
				</div>
			</div>
			<div className="grid grid-cols-1 md:grid-cols-[200px_1fr]">
				<aside
					className="vf-mono max-h-80 overflow-auto p-2 text-xs"
					style={{ borderRight: "1px solid var(--vf-border)" }}
				>
					{files.length === 0 ? (
						<div style={{ color: "var(--vf-text-muted)" }}>No files</div>
					) : (
						files.map((f) => (
							<div key={f.path} className="truncate py-1">
								<span style={{ color: "var(--vf-succeeded)" }}>+{f.additions}</span>{" "}
								<span style={{ color: "var(--vf-failed)" }}>-{f.deletions}</span> {f.path}
							</div>
						))
					)}
				</aside>
				<pre className="vf-mono max-h-80 overflow-auto p-3 text-xs leading-5">
					{lines.length === 0
						? "No diff captured yet."
						: mode === "unified"
							? lines.map((line, i) => {
									const bg = line.startsWith("+")
										? "rgba(16,185,129,0.14)"
										: line.startsWith("-")
											? "rgba(239,68,68,0.14)"
											: "transparent";
									return (
										<div key={`${i}-${line.slice(0, 12)}`} style={{ background: bg }}>
											{line}
										</div>
									);
								})
							: lines.map((line, i) => {
									const isAdd = line.startsWith("+");
									const isDel = line.startsWith("-");
									return (
										<div
											key={`${i}-${line.slice(0, 12)}`}
											className="grid grid-cols-2 gap-2"
											style={{ borderBottom: "1px solid rgba(38,45,56,0.4)" }}
										>
											<span
												style={{
													background: isDel ? "rgba(239,68,68,0.14)" : "transparent",
												}}
											>
												{isAdd ? "" : line}
											</span>
											<span
												style={{
													background: isAdd ? "rgba(16,185,129,0.14)" : "transparent",
												}}
											>
												{isDel ? "" : line}
											</span>
										</div>
									);
								})}
				</pre>
			</div>
		</div>
	);
}

function stripAnsi(input: string): string {
	let out = "";
	for (let i = 0; i < input.length; i++) {
		if (input.charCodeAt(i) === 27 && input[i + 1] === "[") {
			let j = i + 2;
			while (j < input.length && input[j] !== "m") j++;
			i = j;
			continue;
		}
		out += input[i];
	}
	return out;
}

export function AnsiLogConsole({ lines }: { lines: string[] }) {
	return (
		<pre
			className="vf-mono max-h-80 overflow-auto rounded-md p-3 text-xs leading-5"
			style={{
				background: "#06080a",
				border: "1px solid var(--vf-border)",
				color: "#cbd5e1",
			}}
		>
			{lines.length === 0
				? "Waiting for live output..."
				: lines.map((l, i) => <div key={`${i}-${l.slice(0, 10)}`}>{stripAnsi(l)}</div>)}
		</pre>
	);
}
