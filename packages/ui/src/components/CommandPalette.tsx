import * as Dialog from "@radix-ui/react-dialog";
import { useEffect, useRef, useState } from "react";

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
	emptyLabel = "No matching commands.",
	dialogLabel = "Command Palette",
}: {
	open: boolean;
	onClose: () => void;
	items: CommandItem[];
	placeholder?: string;
	emptyLabel?: string;
	dialogLabel?: string;
}) {
	const [query, setQuery] = useState("");
	const [activeIndex, setActiveIndex] = useState(0);
	const inputRef = useRef<HTMLInputElement>(null);

	const filtered = items.filter((item) =>
		`${item.group} ${item.label}`.toLowerCase().includes(query.toLowerCase()),
	);

	useEffect(() => {
		if (!open) {
			setQuery("");
			setActiveIndex(0);
			return;
		}
		requestAnimationFrame(() => inputRef.current?.focus());
	}, [open]);

	useEffect(() => {
		if (activeIndex >= filtered.length) {
			setActiveIndex(0);
		}
	}, [activeIndex, filtered.length]);

	const selectItem = (item: CommandItem | undefined) => {
		if (!item) return;
		item.onSelect();
		onClose();
	};

	return (
		<Dialog.Root
			open={open}
			onOpenChange={(next) => {
				if (!next) onClose();
			}}
		>
			<Dialog.Portal>
				<Dialog.Overlay className="fixed inset-0 z-50" style={{ background: "rgba(0,0,0,0.62)" }} />
				<Dialog.Content
					aria-label={dialogLabel}
					className="fixed top-[14vh] left-1/2 z-50 w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 overflow-hidden rounded-md shadow-2xl"
					style={{
						background: "var(--vf-surface)",
						border: "1px solid var(--vf-border-strong)",
						color: "var(--vf-text)",
					}}
				>
					<Dialog.Title className="sr-only">{dialogLabel}</Dialog.Title>
					<input
						ref={inputRef}
						type="text"
						role="combobox"
						aria-expanded="true"
						aria-controls="vf-command-list"
						aria-label={placeholder}
						value={query}
						onChange={(e) => {
							setQuery(e.target.value);
							setActiveIndex(0);
						}}
						onKeyDown={(e) => {
							if (e.key === "ArrowDown") {
								e.preventDefault();
								setActiveIndex((prev) =>
									filtered.length === 0 ? 0 : (prev + 1) % filtered.length,
								);
							} else if (e.key === "ArrowUp") {
								e.preventDefault();
								setActiveIndex((prev) =>
									filtered.length === 0 ? 0 : (prev - 1 + filtered.length) % filtered.length,
								);
							} else if (e.key === "Enter") {
								e.preventDefault();
								selectItem(filtered[activeIndex]);
							}
						}}
						placeholder={placeholder}
						className="w-full bg-transparent px-4 py-3 text-sm"
						style={{
							borderBottom: "1px solid var(--vf-border)",
							color: "var(--vf-text)",
						}}
					/>
					<div id="vf-command-list" role="listbox" className="max-h-72 overflow-auto p-2">
						{filtered.length === 0 ? (
							<div
								className="px-3 py-4 text-center text-xs"
								style={{ color: "var(--vf-text-muted)" }}
							>
								{emptyLabel}
							</div>
						) : (
							filtered.map((item, idx) => {
								const active = idx === activeIndex;
								return (
									<button
										key={item.id}
										type="button"
										role="option"
										aria-selected={active}
										onMouseEnter={() => setActiveIndex(idx)}
										className="flex w-full cursor-pointer items-center justify-between gap-4 rounded px-3 py-2 text-left text-xs transition-colors"
										style={{
											color: "var(--vf-text)",
											background: active ? "var(--vf-surface-elevated)" : "transparent",
										}}
										onClick={() => selectItem(item)}
									>
										<span className="truncate font-medium">{item.label}</span>
										<span
											className="vf-mono shrink-0 text-[11px]"
											style={{ color: "var(--vf-text-muted)" }}
										>
											{item.group}
										</span>
									</button>
								);
							})
						)}
					</div>
				</Dialog.Content>
			</Dialog.Portal>
		</Dialog.Root>
	);
}
