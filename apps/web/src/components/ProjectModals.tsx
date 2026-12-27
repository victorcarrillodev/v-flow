import type { DirectoryListResponse } from "@vflow/api-client";
import {
	ActionButton,
	ErrorAlert,
	type Locale,
	ModalDialog,
	Skeleton,
	StatusBadge,
	t,
} from "@vflow/ui";
import { ArrowUp, FolderOpen, Trash2 } from "lucide-react";

interface DirectoryExplorerModalProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	locale: Locale;
	browsePath: string;
	onBrowsePathChange: (path: string) => void;
	dirData?: DirectoryListResponse;
	isLoading: boolean;
	error: Error | null;
	onSelectFolder: (path: string, fallbackName?: string) => void;
}

export function DirectoryExplorerModal({
	open,
	onOpenChange,
	locale,
	browsePath,
	onBrowsePathChange,
	dirData,
	isLoading,
	error,
	onSelectFolder,
}: DirectoryExplorerModalProps) {
	return (
		<ModalDialog
			open={open}
			onOpenChange={onOpenChange}
			title={t(locale, "directory_explorer")}
			icon={<FolderOpen size={15} />}
			maxWidthClass="max-w-xl"
		>
			<div className="flex flex-col gap-3 text-[15px]">
				<div className="flex items-center gap-2">
					<ActionButton
						size="sm"
						icon={<ArrowUp size={13} aria-hidden="true" />}
						disabled={!dirData?.parent_path || dirData.parent_path === dirData.current_path}
						onClick={() => onBrowsePathChange(dirData?.parent_path ?? "")}
					>
						{t(locale, "up_directory")}
					</ActionButton>
					<span
						className="vf-mono min-w-0 flex-1 truncate rounded px-2.5 py-1.5"
						style={{
							background: "var(--vf-surface-elevated)",
							border: "1px solid var(--vf-border-subtle)",
						}}
					>
						{dirData?.current_path ?? browsePath}
					</span>
					<ActionButton
						variant="primary"
						size="sm"
						disabled={!dirData?.current_path || isLoading}
						onClick={() => {
							const chosen = dirData?.current_path;
							if (chosen) {
								const parts = chosen.split(/[/\\]/).filter(Boolean);
								onSelectFolder(chosen, parts[parts.length - 1]);
							}
							onOpenChange(false);
						}}
					>
						{t(locale, "select_folder")}
					</ActionButton>
				</div>

				{isLoading ? (
					<Skeleton className="h-40 w-full" />
				) : error ? (
					<ErrorAlert message={error.message} />
				) : (
					<ul
						className="max-h-64 overflow-auto rounded-md"
						style={{ border: "1px solid var(--vf-border)" }}
					>
						{(dirData?.entries ?? []).length === 0 ? (
							<li
								className="px-3 py-4 text-center text-xs"
								style={{ color: "var(--vf-text-muted)" }}
							>
								{t(locale, "empty")}
							</li>
						) : (
							(dirData?.entries ?? []).map((entry) => (
								<li
									key={entry.path}
									className="flex items-center justify-between gap-2 px-3 py-2"
									style={{ borderBottom: "1px solid var(--vf-border-subtle)" }}
								>
									<button
										type="button"
										onClick={() => onBrowsePathChange(entry.path)}
										className="vf-mono flex min-w-0 flex-1 cursor-pointer items-center gap-2 text-left hover:opacity-80"
									>
										<FolderOpen
											size={14}
											aria-hidden="true"
											style={{ color: "var(--vf-accent)" }}
										/>
										<span className="truncate">{entry.name}</span>
										{entry.is_git_repo && (
											<StatusBadge status="succeeded" label={t(locale, "git_repo_badge")} />
										)}
									</button>
									<ActionButton
										size="sm"
										onClick={() => {
											onSelectFolder(entry.path, entry.name);
											onOpenChange(false);
										}}
									>
										{t(locale, "confirm")}
									</ActionButton>
								</li>
							))
						)}
					</ul>
				)}
			</div>
		</ModalDialog>
	);
}

interface DeleteProjectModalProps {
	open: boolean;
	onClose: () => void;
	locale: Locale;
	projectName?: string;
	loading: boolean;
	onConfirm: () => void;
}

export function DeleteProjectModal({
	open,
	onClose,
	locale,
	projectName,
	loading,
	onConfirm,
}: DeleteProjectModalProps) {
	return (
		<ModalDialog
			open={open}
			onOpenChange={(next) => {
				if (!next) onClose();
			}}
			title={projectName ? `${t(locale, "delete")}: ${projectName}` : t(locale, "delete")}
			icon={<Trash2 size={15} />}
			tone="failed"
			description={
				locale === "es"
					? "Esto elimina el registro del proyecto de SQLite sin borrar archivos en disco."
					: "This removes the project registration from SQLite without deleting files on disk."
			}
		>
			<div className="flex justify-end gap-2">
				<ActionButton onClick={onClose}>{t(locale, "cancel")}</ActionButton>
				<ActionButton variant="danger" loading={loading} onClick={onConfirm}>
					{t(locale, "confirm")}
				</ActionButton>
			</div>
		</ModalDialog>
	);
}
