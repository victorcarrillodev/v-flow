import * as Dialog from "@radix-ui/react-dialog";
import { CornerDownLeft, Search } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { Kbd } from "./Layout.js";

export interface CommandItem {
	id: string;
	label: string;
	group: string;
	icon?: ReactNode;
	shortcut?: string;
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
				<Dialog.Overlay
					className="fixed inset-0 z-50 backdrop-blur-[3px]"
					style={{ background: "var(--vf-scrim)" }}
				/>
				<Dialog.Content
					aria-label={dialogLabel}
					aria-describedby={undefined}
					className="vf-animate-in fixed top-[14vh] left-1/2 z-50 w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 overflow-hidden rounded-lg"
					style={{
						background: "var(--vf-surface)",
						border: "1px solid var(--vf-border-strong)",
						boxShadow: "var(--vf-shadow-lg)",
						color: "var(--vf-text)",
					}}
				>
					<Dialog.Title className="sr-only">{dialogLabel}</Dialog.Title>
					<div
						className="flex items-center gap-2.5 px-3.5"
						style={{ borderBottom: "1px solid var(--vf-border)" }}
					>
						<Search
							size={15}
							aria-hidden="true"
							className="shrink-0"
							style={{ color: "var(--vf-accent)" }}
						/>
						<input
							ref={inputRef}
							type="text"
							role="combobox"
							aria-expanded="true"
							aria-controls="vf-command-list"
							aria-activedescendant={
								filtered.length > 0 ? `vf-command-option-${activeIndex}` : undefined
							}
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
							className="w-full bg-transparent py-3 text-base outline-none"
							style={{ color: "var(--vf-text)" }}
						/>
						<Kbd>Esc</Kbd>
					</div>

					<div id="vf-command-list" role="listbox" className="max-h-72 overflow-auto p-2">
						{filtered.length === 0 ? (
							<div
								className="px-3 py-6 text-center text-sm"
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
										id={`vf-command-option-${idx}`}
										ref={
											active
												? (el) => {
														if (el && typeof el.scrollIntoView === "function") {
															el.scrollIntoView({ block: "nearest" });
														}
													}
												: undefined
										}
										type="button"
										role="option"
										aria-selected={active}
										onMouseEnter={() => setActiveIndex(idx)}
										className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-md px-3 py-2 text-left text-sm transition-colors"
										style={{
											color: active ? "var(--vf-accent-fg)" : "var(--vf-text)",
											background: active ? "var(--vf-accent-bg)" : "transparent",
											border: active
												? "1px solid var(--vf-accent-border)"
												: "1px solid transparent",
										}}
										onClick={() => selectItem(item)}
									>
										<span className="flex min-w-0 items-center gap-2.5">
											{item.icon && (
												<span
													aria-hidden="true"
													className="shrink-0"
													style={{ color: active ? "var(--vf-accent)" : "var(--vf-text-muted)" }}
												>
													{item.icon}
												</span>
											)}
											<span className="truncate font-medium">{item.label}</span>
										</span>
										<span className="flex shrink-0 items-center gap-2">
											<span className="vf-mono text-xs" style={{ color: "var(--vf-text-muted)" }}>
												{item.group}
											</span>
											{active && (
												<CornerDownLeft
													size={12}
													aria-hidden="true"
													style={{ color: "var(--vf-accent)" }}
												/>
											)}
										</span>
									</button>
								);
							})
						)}
					</div>

					<div
						className="flex items-center justify-between px-3.5 py-2 text-xs"
						style={{
							background: "var(--vf-surface-sunken)",
							borderTop: "1px solid var(--vf-border-subtle)",
							color: "var(--vf-text-muted)",
						}}
					>
						<div className="flex items-center gap-3">
							<span className="inline-flex items-center gap-1">
								<Kbd>↑</Kbd>
								<Kbd>↓</Kbd>
								<span>Navigate</span>
							</span>
							<span className="inline-flex items-center gap-1">
								<Kbd>↵</Kbd>
								<span>Select</span>
							</span>
						</div>
						<span className="vf-mono text-xs">{filtered.length}</span>
					</div>
				</Dialog.Content>
			</Dialog.Portal>
		</Dialog.Root>
	);
}
