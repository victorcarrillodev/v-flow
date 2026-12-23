import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Agent } from "@vflow/api-client";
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
} from "@vflow/ui";
import { Bot, Plus } from "lucide-react";
import { useState } from "react";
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
		mutationFn: () => {
			if (!configAgent) throw new Error("no agent selected");
			const envRefs: Record<string, string> = {};
			if (envKey.trim()) {
				envRefs[envKey.trim()] = envRef.trim();
			}
			return apiClient.updateAgentConfig(configAgent.id, {
				binary_path: binaryPath.trim() || undefined,
				env_refs: Object.keys(envRefs).length > 0 ? envRefs : undefined,
			});
		},
		onSuccess: () => {
			toast.success(t(locale, "agent_saved"));
			setConfigAgent(null);
			setEnvKey("");
			setEnvRef("");
			void qc.invalidateQueries({ queryKey: ["agents"] });
		},
		onError: (err) => toast.error(err instanceof Error ? err.message : "Save failed"),
	});

	const createGenericMutation = useMutation({
		mutationFn: () =>
			apiClient.createGenericAgent({
				id: genId.trim(),
				name: genName.trim(),
				binary_path: genBin.trim(),
				arg_template: ["{{prompt}}"],
			}),
		onSuccess: () => {
			toast.success(t(locale, "generic_agent_created"));
			setGenericOpen(false);
			setGenId("");
			setGenName("");
			setGenBin("");
			void qc.invalidateQueries({ queryKey: ["agents"] });
		},
		onError: (err) => toast.error(err instanceof Error ? err.message : "Create failed"),
	});

	return (
		<div className="flex flex-col gap-4">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<h1 className="text-lg font-semibold tracking-tight">{t(locale, "nav_agents")}</h1>
				<div className="flex gap-2">
					<ActionButton onClick={() => setGenericOpen(true)}>
						<Plus size={14} aria-hidden="true" />
						<span>{t(locale, "add_generic_agent")}</span>
					</ActionButton>
					<ActionButton
						variant="primary"
						loading={detectMutation.isPending}
						onClick={() => detectMutation.mutate()}
					>
						{t(locale, "detect_agents")}
					</ActionButton>
				</div>
			</div>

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
					icon={<Bot size={24} />}
					title={t(locale, "empty")}
					description={t(locale, "no_agents_hint")}
					action={
						<ActionButton variant="primary" onClick={() => detectMutation.mutate()}>
							{t(locale, "detect_agents")}
						</ActionButton>
					}
				/>
			) : (
				<div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
					{agents.map((a) => {
						const st =
							a.available && a.healthy ? "succeeded" : a.available ? "interrupted" : "blocked";
						const stLabel =
							a.available && a.healthy ? "healthy" : a.available ? "degraded" : "unavailable";
						return (
							<Panel
								key={a.id}
								title={a.name}
								actions={<StatusBadge status={st} label={stLabel} />}
							>
								<div className="flex flex-col gap-2 text-xs">
									<div className="vf-mono" style={{ color: "var(--vf-text-muted)" }}>
										{a.adapter_type} · {a.version || "not detected"}
									</div>
									{a.binary_path && (
										<div className="vf-mono truncate text-[11px]" title={a.binary_path}>
											{a.binary_path}
										</div>
									)}
									{a.health_detail && !a.healthy && (
										<div
											className="vf-mono rounded px-2 py-1 text-[11px]"
											style={{
												background: "var(--vf-failed-tint)",
												border: "1px solid var(--vf-failed)",
											}}
										>
											{a.health_detail}
										</div>
									)}
									<div>Network: {a.network_required ? "required" : "offline"}</div>
									<div className="vf-mono flex flex-wrap gap-1">
										{(a.capabilities ?? []).map((cap) => (
											<span
												key={cap}
												className="rounded px-1.5 py-0.5 text-[11px]"
												style={{
													background: "var(--vf-surface-elevated)",
													border: "1px solid var(--vf-border)",
												}}
											>
												{cap}
											</span>
										))}
									</div>
									<div className="flex gap-1.5 pt-1">
										<ActionButton
											loading={healthMutation.isPending && healthMutation.variables === a.id}
											onClick={() => healthMutation.mutate(a.id)}
										>
											{t(locale, "health_check")}
										</ActionButton>
										<ActionButton
											onClick={() => {
												setConfigAgent(a);
												setBinaryPath(a.config?.binary_path ?? a.binary_path ?? "");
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

			<ModalDialog
				open={configAgent !== null}
				onOpenChange={(open) => {
					if (!open) setConfigAgent(null);
				}}
				title={`${t(locale, "configure")}: ${configAgent?.name ?? ""}`}
			>
				<div className="flex flex-col gap-3">
					<div className="flex flex-col gap-1">
						<FieldLabel htmlFor="agent-bin">binary_path</FieldLabel>
						<TextInput
							id="agent-bin"
							value={binaryPath}
							onChange={(e) => setBinaryPath(e.target.value)}
							placeholder="/usr/local/bin/claude"
							className="vf-mono"
						/>
					</div>
					<div className="grid grid-cols-2 gap-2">
						<div className="flex flex-col gap-1">
							<FieldLabel htmlFor="agent-env-key">Env var name</FieldLabel>
							<TextInput
								id="agent-env-key"
								value={envKey}
								onChange={(e) => setEnvKey(e.target.value)}
								placeholder="ANTHROPIC_API_KEY"
								className="vf-mono"
							/>
						</div>
						<div className="flex flex-col gap-1">
							<FieldLabel htmlFor="agent-env-ref">Secret ref</FieldLabel>
							<TextInput
								id="agent-env-ref"
								value={envRef}
								onChange={(e) => setEnvRef(e.target.value)}
								placeholder="env://ANTHROPIC_API_KEY"
								className="vf-mono"
							/>
						</div>
					</div>
					<div className="flex justify-end gap-2 pt-2">
						<ActionButton onClick={() => setConfigAgent(null)}>{t(locale, "cancel")}</ActionButton>
						<ActionButton
							variant="primary"
							loading={updateConfigMutation.isPending}
							onClick={() => updateConfigMutation.mutate()}
						>
							{t(locale, "save")}
						</ActionButton>
					</div>
				</div>
			</ModalDialog>

			<ModalDialog
				open={genericOpen}
				onOpenChange={setGenericOpen}
				title={t(locale, "add_generic_agent")}
			>
				<div className="flex flex-col gap-3">
					<div className="flex flex-col gap-1">
						<FieldLabel htmlFor="gen-id">ID</FieldLabel>
						<TextInput
							id="gen-id"
							value={genId}
							onChange={(e) => setGenId(e.target.value)}
							placeholder="my-cli-agent"
							className="vf-mono"
						/>
					</div>
					<div className="flex flex-col gap-1">
						<FieldLabel htmlFor="gen-name">Name</FieldLabel>
						<TextInput
							id="gen-name"
							value={genName}
							onChange={(e) => setGenName(e.target.value)}
							placeholder="My CLI Agent"
						/>
					</div>
					<div className="flex flex-col gap-1">
						<FieldLabel htmlFor="gen-bin">binary_path</FieldLabel>
						<TextInput
							id="gen-bin"
							value={genBin}
							onChange={(e) => setGenBin(e.target.value)}
							placeholder="/usr/local/bin/my-agent"
							className="vf-mono"
						/>
					</div>
					<div className="flex justify-end gap-2 pt-2">
						<ActionButton onClick={() => setGenericOpen(false)}>{t(locale, "cancel")}</ActionButton>
						<ActionButton
							variant="primary"
							loading={createGenericMutation.isPending}
							disabled={!genId.trim() || !genName.trim() || !genBin.trim()}
							onClick={() => createGenericMutation.mutate()}
						>
							{t(locale, "create")}
						</ActionButton>
					</div>
				</div>
			</ModalDialog>
		</div>
	);
}
