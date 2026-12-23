import { useEffect, useState } from "react";

export interface CommandItem {
	id: string;
	label: string;
	group: string;
	onSelect: () => void;
}

export function CommandPalette({
	open,
	onClose,
	items,
	placeholder = "Type a command...",
}: {
	open: boolean;
	onClose: () => void;
	items: CommandItem[];
	placeholder?: string;
}) {
	const [query, setQuery] = useState("");

	useEffect(() => {
		if (!open) setQuery("");
	}, [open]);

	if (!open) return null;

	const filtered = items.filter((item) =>
		`${item.group} ${item.label}`.toLowerCase().includes(query.toLowerCase()),
	);

	return (
		<div
			role="dialog"
			aria-modal="true"
			className="fixed inset-0 z-50 flex items-start justify-center pt-24"
			style={{ background: "rgba(0,0,0,0.65)" }}
			onClick={onClose}
			onKeyDown={(e) => {
				if (e.key === "Escape") onClose();
			}}
		>
			<div
				role="document"
				className="w-full max-w-lg rounded-md shadow-2xl"
				style={{
					background: "var(--vf-surface)",
					border: "1px solid var(--vf-border)",
				}}
				onClick={(e) => e.stopPropagation()}
				onKeyDown={(e) => e.stopPropagation()}
			>
				<input
					type="text"
					value={query}
					onChange={(e) => setQuery(e.target.value)}
					placeholder={placeholder}
					className="w-full bg-transparent px-4 py-3 text-sm outline-none"
					style={{
						borderBottom: "1px solid var(--vf-border)",
						color: "var(--vf-text)",
					}}
				/>
				<ul className="max-h-72 overflow-auto p-2">
					{filtered.map((item) => (
						<li key={item.id}>
							<button
								type="button"
								className="flex w-full cursor-pointer items-center justify-between rounded px-3 py-2 text-left text-sm hover:opacity-90"
								style={{ color: "var(--vf-text)" }}
								onClick={() => {
									item.onSelect();
									onClose();
								}}
							>
								<span>{item.label}</span>
								<span className="vf-mono text-xs" style={{ color: "var(--vf-text-muted)" }}>
									{item.group}
								</span>
							</button>
						</li>
					))}
				</ul>
			</div>
		</div>
	);
}
