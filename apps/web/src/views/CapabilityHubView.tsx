import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Capability } from "@vflow/api-client";
import {
	ActionButton,
	CapabilityCategoryIcon,
	EmptyState,
	ErrorAlert,
	FieldLabel,
	getCapabilityCategoryTone,
	type I18nKey,
	IconWell,
	ModalDialog,
	PageHeader,
	Panel,
	SelectInput,
	Skeleton,
	StatusBadge,
	TextInput,
	t,
	toast,
	tStatus,
} from "@vflow/ui";
import { ArrowRight, Link2, ScanSearch, Search, ShieldBan, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { apiClient, detectRuntimeActor, useAppStore } from "../store/appStore.js";

const CATEGORIES = [
	"all",
	"skill",
	"project_skill",
	"hook",
	"mcp",
	"rule",
	"tool",
	"extension",
] as const;

export function CapabilityHubView() {
	const qc = useQueryClient();
	const { locale, selectedProjectId } = useAppStore();
	const [cat, setCat] = useState("all");
	const [search, setSearch] = useState("");
	const [bindCapId, setBindCapId] = useState<string>("");
	const [targetType, setTargetType] = useState("project");
	const [targetId, setTargetId] = useState("");

	const projectsQ = useQuery({ queryKey: ["projects"], queryFn: () => apiClient.listProjects() });
	const agentsQ = useQuery({ queryKey: ["agents"], queryFn: () => apiClient.listAgents() });
	const activeProjectId = selectedProjectId || projectsQ.data?.[0]?.id || "";

	const capsQ = useQuery({
		queryKey: ["capabilities", selectedProjectId],
		queryFn: () => apiClient.listCapabilities(selectedProjectId || undefined),
	});
	const caps = capsQ.data ?? [];
	const bindCap: Capability | null = caps.find((c) => c.id === bindCapId) ?? null;
	const bindingsQ = useQuery({
		queryKey: ["cap-bindings", bindCap?.id],
		queryFn: () => apiClient.listCapabilityBindings(bindCap?.id ?? ""),
		enabled: Boolean(bindCap?.id),
	});

	const scanMutation = useMutation({
		mutationFn: () => apiClient.triggerDiscoveryScan(activeProjectId),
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
			void qc.invalidateQueries({ queryKey: ["capabilities"] });
			void qc.invalidateQueries({ queryKey: ["approvals"] });
			void qc.invalidateQueries({ queryKey: ["audit"] });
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
			<PageHeader
				icon={<ShieldCheck size={18} />}
				tone="verifying"
				title={t(locale, "nav_capabilities")}
				subtitle={t(locale, "capabilities_subtitle")}
				actions={
					<ActionButton
						variant="primary"
						size="sm"
						icon={<ScanSearch size={14} aria-hidden="true" />}
						disabled={!activeProjectId}
						loading={scanMutation.isPending}
						onClick={() => scanMutation.mutate()}
					>
						{t(locale, "scan_caps")}
					</ActionButton>
				}
			/>

			{capsQ.error && (
				<ErrorAlert
					message={capsQ.error.message}
					onRetry={() => void capsQ.refetch()}
					retryLabel={t(locale, "retry")}
				/>
			)}

			<div className="flex flex-wrap items-center justify-between gap-2">
				<div className="flex flex-wrap gap-1.5">
					{CATEGORIES.map((c) => {
						const count = c === "all" ? caps.length : caps.filter((x) => x.category === c).length;
						return (
							<ActionButton
								key={c}
								size="sm"
								variant={cat === c ? "primary" : "default"}
								icon={<CapabilityCategoryIcon category={c} size={12} />}
								onClick={() => setCat(c)}
							>
								<span>{t(locale, `cat_${c}` as I18nKey)}</span>
								<span className="vf-mono vf-tabular opacity-70">({count})</span>
							</ActionButton>
						);
					})}
				</div>
				<TextInput
					aria-label="Filter capabilities"
					leadingIcon={<Search size={13} />}
					value={search}
					onChange={(e) => setSearch(e.target.value)}
					placeholder="Search name, ecosystem, path..."
					className="w-64"
				/>
			</div>

			<Panel
				title={t(locale, "nav_capabilities")}
				icon={<ShieldCheck size={14} />}
				tone="verifying"
				count={filtered.length}
				noPadding
			>
				{capsQ.isLoading ? (
					<div className="p-4">
						<Skeleton className="h-32 w-full" />
					</div>
				) : filtered.length === 0 ? (
					<div className="p-4">
						<EmptyState
							icon={<ShieldCheck size={20} />}
							title={t(locale, "empty")}
							description={t(locale, "no_capabilities_hint")}
						/>
					</div>
				) : (
					<div className="overflow-x-auto">
						<table className="vf-table">
							<thead>
								<tr>
									<th>Name</th>
									<th>Category</th>
									<th>Scope</th>
									<th>Ecosystem</th>
									<th>Source</th>
									<th>Trust</th>
									<th>SHA-256</th>
									<th className="text-right">Actions</th>
								</tr>
							</thead>
							<tbody>
								{filtered.map((cap) => {
									const tone = getCapabilityCategoryTone(cap.category);
									return (
										<tr key={cap.id}>
											<td className="font-semibold">{cap.name}</td>
											<td>
												<span className="vf-mono inline-flex items-center gap-1.5">
													<IconWell tone={tone} size="xs">
														<CapabilityCategoryIcon category={cap.category} size={11} />
													</IconWell>
													<span>{cap.category}</span>
												</span>
											</td>
											<td className="vf-mono">{cap.scope}</td>
											<td className="vf-mono">{cap.ecosystem}</td>
											<td
												className="vf-mono max-w-48 truncate"
												style={{ color: "var(--vf-text-muted)" }}
												title={cap.source_path}
											>
												{cap.source_path}
											</td>
											<td>
												<StatusBadge
													status={cap.trust_status}
													label={tStatus(locale, cap.trust_status)}
												/>
											</td>
											<td className="vf-mono" style={{ color: "var(--vf-text-muted)" }}>
												{cap.content_sha256.slice(0, 12)}
												{cap.previous_sha256 && (
													<span
														className="inline-flex items-center gap-1 pl-1"
														style={{ color: "var(--vf-approval-fg)" }}
													>
														<ArrowRight size={10} aria-hidden="true" />
														<span>was {cap.previous_sha256.slice(0, 8)}</span>
													</span>
												)}
											</td>
											<td className="text-right">
												<div className="flex justify-end gap-1.5">
													<ActionButton
														size="sm"
														icon={<Link2 size={12} aria-hidden="true" />}
														onClick={() => {
															setBindCapId(cap.id);
															setTargetId("");
														}}
													>
														Bind
													</ActionButton>
													<ActionButton
														size="sm"
														variant="primary"
														disabled={cap.trust_status === "trusted"}
														icon={<ShieldCheck size={12} aria-hidden="true" />}
														loading={
															trustMutation.isPending && trustMutation.variables?.id === cap.id
														}
														onClick={() => trustMutation.mutate({ id: cap.id, status: "trusted" })}
													>
														{t(locale, "trust")}
													</ActionButton>
													<ActionButton
														size="sm"
														variant="danger"
														disabled={cap.trust_status === "blocked"}
														icon={<ShieldBan size={12} aria-hidden="true" />}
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
									);
								})}
							</tbody>
						</table>
					</div>
				)}
			</Panel>

			<ModalDialog
				open={bindCap !== null}
				onOpenChange={(open) => {
					if (!open) {
						setBindCapId("");
						setTargetId("");
					}
				}}
				icon={<Link2 size={15} />}
				title={`Bindings: ${bindCap?.name ?? ""}`}
			>
				<div className="flex flex-col gap-3 text-[15px]">
					{bindCap && bindCap.trust_status !== "trusted" && (
						<div
							className="rounded-md px-2.5 py-2"
							style={{
								background: "var(--vf-approval-bg)",
								border: "1px solid var(--vf-approval-border)",
							}}
						>
							{t(locale, "bind_trusted_only")}
						</div>
					)}
					<div className="grid grid-cols-[120px_1fr_auto] gap-2">
						<div>
							<FieldLabel htmlFor="bind-type">Target type</FieldLabel>
							<SelectInput
								id="bind-type"
								value={targetType}
								onChange={(e) => {
									setTargetType(e.target.value);
									setTargetId("");
								}}
								className="vf-mono mt-1 w-full"
							>
								<option value="project">project</option>
								<option value="agent">agent</option>
								<option value="task">task</option>
							</SelectInput>
						</div>
						<div>
							<FieldLabel htmlFor="bind-target">Target ID</FieldLabel>
							{targetType === "project" && (projectsQ.data ?? []).length > 0 ? (
								<SelectInput
									id="bind-target"
									value={targetId}
									onChange={(e) => setTargetId(e.target.value)}
									className="vf-mono mt-1 w-full"
								>
									<option value="">Select project...</option>
									{(projectsQ.data ?? []).map((p) => (
										<option key={p.id} value={p.id}>
											{p.name} ({p.id.slice(0, 8)})
										</option>
									))}
								</SelectInput>
							) : targetType === "agent" && (agentsQ.data ?? []).length > 0 ? (
								<SelectInput
									id="bind-target"
									value={targetId}
									onChange={(e) => setTargetId(e.target.value)}
									className="vf-mono mt-1 w-full"
								>
									<option value="">Select agent...</option>
									{(agentsQ.data ?? []).map((a) => (
										<option key={a.id} value={a.id}>
											{a.name} ({a.id})
										</option>
									))}
								</SelectInput>
							) : (
								<TextInput
									id="bind-target"
									value={targetId}
									onChange={(e) => setTargetId(e.target.value)}
									placeholder={activeProjectId || "target-id"}
									className="vf-mono mt-1 w-full"
								/>
							)}
						</div>
						<div className="flex items-end">
							<ActionButton
								variant="primary"
								disabled={!targetId.trim() || bindCap?.trust_status !== "trusted"}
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
						<EmptyState icon={<Link2 size={18} />} title={t(locale, "empty")} />
					) : (
						<ul className="vf-mono flex flex-col gap-1.5">
							{(bindingsQ.data ?? []).map((b) => (
								<li key={b.id} className="vf-card px-2.5 py-1.5">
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
