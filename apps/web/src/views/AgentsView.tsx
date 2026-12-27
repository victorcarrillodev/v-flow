import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Agent } from "@vflow/api-client";
import {
	ActionButton,
	AgentAdapterIcon,
	EmptyState,
	ErrorAlert,
	PageHeader,
	Panel,
	Skeleton,
	StatusBadge,
	t,
	toast,
	tStatus,
} from "@vflow/ui";
import {
	AlertTriangle,
	Bot,
	HeartPulse,
	Plus,
	Radar,
	SlidersHorizontal,
	Terminal,
	Wifi,
	WifiOff,
} from "lucide-react";
import { useState } from "react";
import { AddGenericAgentModal, ConfigureAgentModal } from "../components/AgentModals.js";
import { apiClient, useAppStore } from "../store/appStore.js";

export function AgentsView() {
	const qc = useQueryClient();
	const { locale } = useAppStore();
	const [configAgent, setConfigAgent] = useState<Agent | null>(null);
	const [binaryPath, setBinaryPath] = useState("");
	const [envKey, setEnvKey] = useState("");
	const [envRef, setEnvRef] = useState("");

	const [genericOpen, setGenericOpen] = useState(false);
	const [genId, setGenId] = useState("");
	const [genName, setGenName] = useState("");
	const [genBin, setGenBin] = useState("");
	const [genArgs, setGenArgs] = useState("{{prompt}}");
	const [genNet, setGenNet] = useState(false);

	const agentsQ = useQuery({
		queryKey: ["agents"],
		queryFn: () => apiClient.listAgents(),
	});
	const agents = agentsQ.data ?? [];

	const detectMutation = useMutation({
		mutationFn: () => apiClient.detectAgents(),
		onSuccess: (list) => {
			const avail = list.filter((a) => a.available && a.healthy).length;
			toast.success(`${t(locale, "agents_detected")} (${avail}/${list.length})`);
			void qc.invalidateQueries({ queryKey: ["agents"] });
		},
		onError: (err) => toast.error(err instanceof Error ? err.message : "Detect failed"),
	});

	const healthMutation = useMutation({
		mutationFn: (id: string) => apiClient.checkAgentHealth(id),
		onSuccess: (res) => {
			if (res.healthy) {
				toast.success(`${res.id}: healthy (${res.detail})`);
			} else {
				toast.warning(`${res.id}: unhealthy (${res.detail})`);
			}
			void qc.invalidateQueries({ queryKey: ["agents"] });
		},
		onError: (err) => toast.error(err instanceof Error ? err.message : "Health check failed"),
	});

	const updateConfigMutation = useMutation({
		mutationFn: ({
			agentId,
			binaryPath: nextBin,
			envRefs,
		}: {
			agentId: string;
			binaryPath: string;
			envRefs?: Record<string, string>;
		}) =>
			apiClient.updateAgentConfig(agentId, {
				binary_path: nextBin,
				env_refs: envRefs && Object.keys(envRefs).length > 0 ? envRefs : undefined,
			}),
		onSuccess: (updated) => {
			toast.success(t(locale, "agent_saved"));
			setConfigAgent(updated);
			setBinaryPath(updated.config?.binary_path ?? updated.binary_path ?? "");
			setEnvKey("");
			setEnvRef("");
			void qc.invalidateQueries({ queryKey: ["agents"] });
		},
		onError: (err) => toast.error(err instanceof Error ? err.message : "Save failed"),
	});

	const createGenericMutation = useMutation({
		mutationFn: () => {
			const parsedArgs = genArgs
				.split("\n")
				.map((s) => s.trim())
				.filter(Boolean);
			return apiClient.createGenericAgent({
				id: genId.trim(),
				name: genName.trim(),
				binary_path: genBin.trim(),
				arg_template: parsedArgs.length > 0 ? parsedArgs : ["{{prompt}}"],
				network_required: genNet,
			});
		},
		onSuccess: () => {
			toast.success(t(locale, "generic_agent_created"));
			setGenericOpen(false);
			setGenId("");
			setGenName("");
			setGenBin("");
			setGenArgs("{{prompt}}");
			setGenNet(false);
			void qc.invalidateQueries({ queryKey: ["agents"] });
		},
		onError: (err) => toast.error(err instanceof Error ? err.message : "Create failed"),
	});

	return (
		<div className="flex flex-col gap-4">
			<PageHeader
				icon={<Bot size={18} />}
				tone="accent"
				title={t(locale, "nav_agents")}
				subtitle={t(locale, "agents_subtitle")}
				actions={
					<>
						<ActionButton
							icon={<Plus size={14} aria-hidden="true" />}
							onClick={() => setGenericOpen(true)}
						>
							<span>{t(locale, "add_generic_agent")}</span>
						</ActionButton>
						<ActionButton
							variant="primary"
							icon={<Radar size={14} aria-hidden="true" />}
							loading={detectMutation.isPending}
							onClick={() => detectMutation.mutate()}
						>
							{t(locale, "detect_agents")}
						</ActionButton>
					</>
				}
			/>

			{agentsQ.error && (
				<ErrorAlert
					message={agentsQ.error.message}
					onRetry={() => void agentsQ.refetch()}
					retryLabel={t(locale, "retry")}
				/>
			)}

			{agentsQ.isLoading ? (
				<div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
					<Skeleton className="h-40 w-full" />
					<Skeleton className="h-40 w-full" />
					<Skeleton className="h-40 w-full" />
				</div>
			) : agents.length === 0 ? (
				<EmptyState
					icon={<Bot size={20} />}
					title={t(locale, "empty")}
					description={t(locale, "no_agents_hint")}
					action={
						<ActionButton
							variant="primary"
							icon={<Radar size={14} aria-hidden="true" />}
							onClick={() => detectMutation.mutate()}
						>
							{t(locale, "detect_agents")}
						</ActionButton>
					}
				/>
			) : (
				<div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
					{agents.map((a) => {
						const st =
							a.available && a.healthy ? "succeeded" : a.available ? "interrupted" : "blocked";
						const stKey =
							a.available && a.healthy ? "healthy" : a.available ? "degraded" : "unavailable";
						const tone = a.available && a.healthy ? "succeeded" : "interrupted";
						return (
							<Panel
								key={a.id}
								title={a.name}
								description={`${a.adapter_type} · ${a.version || "not detected"}`}
								icon={<AgentAdapterIcon adapterType={a.adapter_type} size={14} />}
								tone={tone}
								actions={<StatusBadge status={st} label={tStatus(locale, stKey)} />}
							>
								<div className="flex flex-col gap-2.5 text-sm">
									{a.binary_path && (
										<div
											className="vf-mono flex items-center gap-1.5 rounded px-2.5 py-1.5 text-[13px]"
											style={{
												background: "var(--vf-surface-elevated)",
												border: "1px solid var(--vf-border-subtle)",
											}}
											title={a.binary_path}
										>
											<Terminal
												size={11}
												aria-hidden="true"
												className="shrink-0"
												style={{ color: "var(--vf-text-muted)" }}
											/>
											<span className="truncate">{a.binary_path}</span>
										</div>
									)}

									{a.health_detail && !a.healthy && (
										<div
											className="vf-mono flex items-start gap-2 rounded-md px-2.5 py-2 text-[13px]"
											style={{
												background: "var(--vf-failed-bg)",
												border: "1px solid var(--vf-failed-border)",
												color: "var(--vf-failed-fg)",
											}}
										>
											<AlertTriangle size={13} aria-hidden="true" className="mt-0.5 shrink-0" />
											<span className="break-words">{a.health_detail}</span>
										</div>
									)}

									<div
										className="flex items-center gap-1.5 text-[13px]"
										style={{ color: "var(--vf-text-muted)" }}
									>
										{a.network_required ? (
											<Wifi size={12} aria-hidden="true" style={{ color: "var(--vf-approval)" }} />
										) : (
											<WifiOff
												size={12}
												aria-hidden="true"
												style={{ color: "var(--vf-succeeded)" }}
											/>
										)}
										<span>Network: {a.network_required ? "required" : "offline"}</span>
									</div>

									<div className="vf-mono flex flex-wrap gap-1">
										{(a.capabilities ?? []).map((cap) => (
											<span
												key={cap}
												className="rounded px-2 py-0.5 text-xs"
												style={{
													background: "var(--vf-surface-elevated)",
													border: "1px solid var(--vf-border)",
													color: "var(--vf-text-secondary)",
												}}
											>
												{cap}
											</span>
										))}
									</div>

									<div className="flex gap-1.5 pt-1">
										<ActionButton
											size="sm"
											icon={<HeartPulse size={13} aria-hidden="true" />}
											loading={healthMutation.isPending && healthMutation.variables === a.id}
											onClick={() => healthMutation.mutate(a.id)}
										>
											{t(locale, "health_check")}
										</ActionButton>
										<ActionButton
											size="sm"
											icon={<SlidersHorizontal size={13} aria-hidden="true" />}
											onClick={() => {
												setConfigAgent(a);
												setBinaryPath(a.config?.binary_path ?? a.binary_path ?? "");
												setEnvKey("");
												setEnvRef("");
											}}
										>
											{t(locale, "configure")}
										</ActionButton>
									</div>
								</div>
							</Panel>
						);
					})}
				</div>
			)}

			<ConfigureAgentModal
				locale={locale}
				agent={configAgent}
				binaryPath={binaryPath}
				envKey={envKey}
				envRef={envRef}
				saving={updateConfigMutation.isPending}
				onClose={() => {
					setConfigAgent(null);
					setEnvKey("");
					setEnvRef("");
				}}
				onBinaryPathChange={setBinaryPath}
				onEnvKeyChange={setEnvKey}
				onEnvRefChange={setEnvRef}
				onDeleteEnvRef={(agentId, envVar) =>
					updateConfigMutation.mutate({
						agentId,
						binaryPath: binaryPath.trim(),
						envRefs: { [envVar]: "" },
					})
				}
				onSave={() => {
					if (!configAgent) return;
					const envRefs: Record<string, string> = {};
					if (envKey.trim()) {
						envRefs[envKey.trim()] = envRef.trim();
					}
					updateConfigMutation.mutate(
						{
							agentId: configAgent.id,
							binaryPath: binaryPath.trim(),
							envRefs,
						},
						{
							onSuccess: () => {
								setConfigAgent(null);
								setEnvKey("");
								setEnvRef("");
							},
						},
					);
				}}
			/>

			<AddGenericAgentModal
				locale={locale}
				open={genericOpen}
				genId={genId}
				genName={genName}
				genBin={genBin}
				genArgs={genArgs}
				genNet={genNet}
				creating={createGenericMutation.isPending}
				onOpenChange={setGenericOpen}
				onGenIdChange={setGenId}
				onGenNameChange={setGenName}
				onGenBinChange={setGenBin}
				onGenArgsChange={setGenArgs}
				onGenNetChange={setGenNet}
				onCreate={() => createGenericMutation.mutate()}
			/>
		</div>
	);
}
