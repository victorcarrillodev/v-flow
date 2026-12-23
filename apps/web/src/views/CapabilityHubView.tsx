import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Capability } from "@vflow/api-client";
import {
	ActionButton,
	EmptyState,
	ErrorAlert,
	FieldLabel,
	ModalDialog,
	Panel,
	Skeleton,
	StatusBadge,
	TextInput,
	t,
	toast,
	tStatus,
} from "@vflow/ui";
import { ShieldCheck } from "lucide-react";
import { useState } from "react";
import { apiClient, detectRuntimeActor, useAppStore } from "../store/appStore.js";

const CATEGORIES = ["all", "skill", "project_skill", "hook", "mcp", "rule", "tool", "extension"];

export function CapabilityHubView() {
	const qc = useQueryClient();
	const { locale, selectedProjectId } = useAppStore();
	const [cat, setCat] = useState("all");
	const [search, setSearch] = useState("");
	const [bindCap, setBindCap] = useState<Capability | null>(null);
	const [targetType, setTargetType] = useState("project");
	const [targetId, setTargetId] = useState("");

	const capsQ = useQuery({
		queryKey: ["capabilities", selectedProjectId],
		queryFn: () => apiClient.listCapabilities(selectedProjectId || undefined),
	});
	const bindingsQ = useQuery({
		queryKey: ["cap-bindings", bindCap?.id],
		queryFn: () => apiClient.listCapabilityBindings(bindCap?.id ?? ""),
		enabled: Boolean(bindCap?.id),
	});

	const scanMutation = useMutation({
		mutationFn: () => apiClient.triggerDiscoveryScan(selectedProjectId),
		onSuccess: (res) => {
			toast.success(`${t(locale, "scan_completed")} (${res.discovered} / ${res.quarantined})`);
			void qc.invalidateQueries({ queryKey: ["capabilities"] });
			void qc.invalidateQueries({ queryKey: ["approvals"] });
		},
		onError: (err) => toast.error(err instanceof Error ? err.message : "Scan failed"),
	});

	const trustMutation = useMutation({
		mutationFn: ({ id, status }: { id: string; status: "trusted" | "blocked" }) =>
			apiClient.trustCapability(id, { trust_status: status, actor: detectRuntimeActor() }),
		onSuccess: (cap) => {
			toast.success(`${cap.name}: ${tStatus(locale, cap.trust_status)}`);
			void qc.invalidateQueries();
		},
		onError: (err) => toast.error(err instanceof Error ? err.message : "Trust update failed"),
	});

	const bindMutation = useMutation({
		mutationFn: () => {
			if (!bindCap) throw new Error("no capability");
			return apiClient.createCapabilityBinding(bindCap.id, {
				target_type: targetType,
				target_id: targetId.trim(),
				enabled: true,
			});
		},
		onSuccess: () => {
			setTargetId("");
			toast.success("Binding created");
			void qc.invalidateQueries({ queryKey: ["cap-bindings", bindCap?.id] });
		},
		onError: (err) => toast.error(err instanceof Error ? err.message : "Binding failed"),
	});

	const caps = capsQ.data ?? [];
	const filtered = caps.filter((c) => {
		if (cat !== "all" && c.category !== cat) return false;
		if (search.trim()) {
			return `${c.name} ${c.ecosystem} ${c.source_path}`
				.toLowerCase()
				.includes(search.toLowerCase());
		}
		return true;
	});

	return (
		<div className="flex flex-col gap-4">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<h1 className="text-lg font-semibold tracking-tight">{t(locale, "nav_capabilities")}</h1>
				<ActionButton
					variant="primary"
					disabled={!selectedProjectId}
					loading={scanMutation.isPending}
					onClick={() => scanMutation.mutate()}
				>
					{t(locale, "scan_caps")}
				</ActionButton>
			</div>

			{capsQ.error && (
				<ErrorAlert
					message={capsQ.error.message}
					onRetry={() => void capsQ.refetch()}
					retryLabel={t(locale, "retry")}
				/>
			)}

			<div className="flex flex-wrap items-center justify-between gap-2">
				<div className="flex flex-wrap gap-1.5">
					{CATEGORIES.map((c) => (
						<ActionButton
							key={c}
							variant={cat === c ? "primary" : "default"}
							onClick={() => setCat(c)}
						>
							{c}
						</ActionButton>
					))}
				</div>
				<TextInput
					aria-label="Filter capabilities"
					value={search}
					onChange={(e) => setSearch(e.target.value)}
					placeholder="Search name, ecosystem, path..."
					className="w-60"
				/>
			</div>

			<Panel title={`${t(locale, "nav_capabilities")} (${filtered.length})`}>
				{capsQ.isLoading ? (
					<Skeleton className="h-32 w-full" />
				) : filtered.length === 0 ? (
					<EmptyState
						icon={<ShieldCheck size={24} />}
						title={t(locale, "empty")}
						description={t(locale, "no_capabilities_hint")}
					/>
				) : (
					<div className="overflow-x-auto">
						<table className="w-full text-left text-xs">
							<thead style={{ color: "var(--vf-text-muted)" }}>
								<tr>
									<th className="py-2 pr-3">Name</th>
									<th className="pr-3">Category</th>
									<th className="pr-3">Scope</th>
									<th className="pr-3">Ecosystem</th>
									<th className="pr-3">Source</th>
									<th className="pr-3">Trust</th>
									<th className="pr-3">SHA-256</th>
									<th className="text-right">Actions</th>
								</tr>
							</thead>
							<tbody>
								{filtered.map((cap) => (
									<tr key={cap.id} style={{ borderTop: "1px solid var(--vf-border)" }}>
										<td className="py-2 pr-3 font-medium">{cap.name}</td>
										<td className="vf-mono pr-3">{cap.category}</td>
										<td className="vf-mono pr-3">{cap.scope}</td>
										<td className="vf-mono pr-3">{cap.ecosystem}</td>
										<td
											className="vf-mono max-w-48 truncate pr-3"
											style={{ color: "var(--vf-text-muted)" }}
											title={cap.source_path}
										>
											{cap.source_path}
										</td>
										<td className="pr-3">
											<StatusBadge
												status={cap.trust_status}
												label={tStatus(locale, cap.trust_status)}
											/>
										</td>
										<td className="vf-mono pr-3" style={{ color: "var(--vf-text-muted)" }}>
											{cap.content_sha256.slice(0, 12)}
											{cap.previous_sha256 && (
												<span style={{ color: "var(--vf-approval)" }}>
													{" "}
													(was {cap.previous_sha256.slice(0, 8)})
												</span>
											)}
										</td>
										<td className="py-2 text-right">
											<div className="flex justify-end gap-1.5">
												<ActionButton onClick={() => setBindCap(cap)}>Bind</ActionButton>
												<ActionButton
													variant="primary"
													loading={
														trustMutation.isPending && trustMutation.variables?.id === cap.id
													}
													onClick={() => trustMutation.mutate({ id: cap.id, status: "trusted" })}
												>
													{t(locale, "trust")}
												</ActionButton>
												<ActionButton
													variant="danger"
													loading={
														trustMutation.isPending && trustMutation.variables?.id === cap.id
													}
													onClick={() => trustMutation.mutate({ id: cap.id, status: "blocked" })}
												>
													{t(locale, "block")}
												</ActionButton>
											</div>
										</td>
									</tr>
								))}
							</tbody>
						</table>
					</div>
				)}
			</Panel>

			<ModalDialog
				open={bindCap !== null}
				onOpenChange={(open) => {
					if (!open) setBindCap(null);
				}}
				title={`Bindings: ${bindCap?.name ?? ""}`}
			>
				<div className="flex flex-col gap-3 text-xs">
					<div className="grid grid-cols-[120px_1fr_auto] gap-2">
						<div>
							<FieldLabel htmlFor="bind-type">Target type</FieldLabel>
							<select
								id="bind-type"
								value={targetType}
								onChange={(e) => setTargetType(e.target.value)}
								className="vf-mono mt-1 w-full rounded px-2 py-1.5 text-xs"
								style={{
									background: "var(--vf-surface-elevated)",
									border: "1px solid var(--vf-border)",
									color: "var(--vf-text)",
								}}
							>
								<option value="project">project</option>
								<option value="agent">agent</option>
								<option value="task">task</option>
							</select>
						</div>
						<div>
							<FieldLabel htmlFor="bind-target">Target ID</FieldLabel>
							<TextInput
								id="bind-target"
								value={targetId}
								onChange={(e) => setTargetId(e.target.value)}
								placeholder={selectedProjectId || "target-id"}
								className="vf-mono mt-1 w-full"
							/>
						</div>
						<div className="flex items-end">
							<ActionButton
								variant="primary"
								disabled={!targetId.trim()}
								loading={bindMutation.isPending}
								onClick={() => bindMutation.mutate()}
							>
								Add
							</ActionButton>
						</div>
					</div>
					{bindingsQ.isLoading ? (
						<Skeleton className="h-12 w-full" />
					) : (bindingsQ.data ?? []).length === 0 ? (
						<EmptyState title={t(locale, "empty")} />
					) : (
						<ul className="vf-mono flex flex-col gap-1">
							{(bindingsQ.data ?? []).map((b) => (
								<li
									key={b.id}
									className="rounded px-2 py-1"
									style={{ background: "var(--vf-surface-elevated)" }}
								>
									{b.target_type}:{b.target_id} ({b.enabled ? "enabled" : "disabled"})
								</li>
							))}
						</ul>
					)}
				</div>
			</ModalDialog>
		</div>
	);
}
