import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Approval } from "@vflow/api-client";
import {
	ActionButton,
	EmptyState,
	FieldLabel,
	SelectInput,
	SlideDrawer,
	StatusBadge,
	TextArea,
	t,
	toast,
	tStatus,
} from "@vflow/ui";
import { CheckCircle2, ShieldAlert, XCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { apiClient, detectRuntimeActor, useAppStore } from "../store/appStore.js";

export function ApprovalDrawer({ approvals }: { approvals: Approval[] }) {
	const qc = useQueryClient();
	const {
		locale,
		approvalDrawerOpen,
		selectedApprovalId,
		closeApprovalDrawer,
		openApprovalDrawer,
	} = useAppStore();
	const [note, setNote] = useState("");
	const [chosenOption, setChosenOption] = useState("");

	const active = approvals.find((a) => a.id === selectedApprovalId) ?? approvals[0] ?? null;

	useEffect(() => {
		if (!approvalDrawerOpen || !active) return;
		setNote("");
		const allowed =
			active.payload?.allowed_actions
				?.split(",")
				.map((s: string) => s.trim())
				.filter(Boolean) ?? [];
		setChosenOption(allowed[0] ?? "");
	}, [approvalDrawerOpen, active?.id, active?.payload?.allowed_actions]);

	const decideMutation = useMutation({
		mutationFn: ({ id, decision }: { id: string; decision: "approved" | "rejected" }) =>
			apiClient.decideApproval(id, {
				decision,
				actor: detectRuntimeActor(),
				note: note.trim() || undefined,
				chosen_option: chosenOption || undefined,
			}),
		onSuccess: () => {
			toast.success(t(locale, "approval_decided"));
			setNote("");
			for (const queryKey of [
				["approvals"],
				["executions"],
				["runs"],
				["tasks"],
				["capabilities"],
				["audit"],
			]) {
				void qc.invalidateQueries({ queryKey });
			}
			closeApprovalDrawer();
		},
		onError: (err) => {
			toast.error(err instanceof Error ? err.message : "Failed to decide approval");
		},
	});

	const options = active?.payload?.allowed_actions
		? active.payload.allowed_actions
				.split(",")
				.map((s: string) => s.trim())
				.filter(Boolean)
		: [];

	const riskTone =
		active?.risk_level === "high" || active?.risk_level === "critical"
			? "failed"
			: active?.risk_level === "medium"
				? "approval"
				: "accent";

	return (
		<SlideDrawer
			open={approvalDrawerOpen}
			onOpenChange={(open) => {
				if (!open) closeApprovalDrawer();
			}}
			icon={<ShieldAlert size={16} />}
			tone="approval"
			title={t(locale, "approval_drawer_title")}
		>
			{!active ? (
				<EmptyState icon={<ShieldAlert size={18} />} title={t(locale, "empty")} />
			) : (
				<div className="flex flex-col gap-4 text-[15px]">
					{approvals.length > 1 && (
						<div className="flex flex-wrap gap-1.5">
							{approvals.map((app) => (
								<ActionButton
									key={app.id}
									size="sm"
									variant={app.id === active.id ? "amber" : "default"}
									onClick={() => openApprovalDrawer(app.id)}
								>
									{app.gate_type} · {app.id.slice(0, 6)}
								</ActionButton>
							))}
						</div>
					)}

					<div className="vf-card flex flex-col gap-2.5 p-3.5">
						<div className="flex items-center justify-between gap-2">
							<span className="vf-mono font-semibold">{active.gate_type}</span>
							<StatusBadge status={active.status} label={tStatus(locale, active.status)} />
						</div>
						<div className="flex items-center gap-2">
							<span style={{ color: "var(--vf-text-muted)" }}>Risk:</span>
							<StatusBadge
								status={
									riskTone === "failed" ? "failed" : riskTone === "approval" ? "partial" : "ready"
								}
								label={active.risk_level}
							/>
						</div>
						<p className="m-0 leading-relaxed" style={{ color: "var(--vf-text-secondary)" }}>
							{active.reason}
						</p>
					</div>

					{active.payload && Object.keys(active.payload).length > 0 && (
						<div className="flex flex-col gap-1.5">
							<FieldLabel>Payload</FieldLabel>
							<pre
								className="vf-mono m-0 max-h-48 overflow-auto rounded-md p-3 text-[11px]"
								style={{
									background: "var(--vf-console-bg)",
									border: "1px solid var(--vf-border)",
									color: "var(--vf-console-fg)",
								}}
							>
								{JSON.stringify(active.payload, null, 2)}
							</pre>
						</div>
					)}

					{options.length > 0 && (
						<div className="flex flex-col gap-1">
							<FieldLabel htmlFor="approval-option">
								{t(locale, "approval_option_label")}
							</FieldLabel>
							<SelectInput
								id="approval-option"
								value={chosenOption}
								onChange={(e) => setChosenOption(e.target.value)}
								className="vf-mono"
							>
								{options.map((opt) => (
									<option key={opt} value={opt}>
										{opt}
									</option>
								))}
							</SelectInput>
						</div>
					)}

					<div className="flex flex-col gap-1">
						<FieldLabel htmlFor="approval-note">{t(locale, "approval_note_label")}</FieldLabel>
						<TextArea
							id="approval-note"
							rows={3}
							value={note}
							onChange={(e) => setNote(e.target.value)}
							placeholder={t(locale, "approval_note_placeholder")}
						/>
					</div>

					<div className="flex gap-2 pt-2">
						<ActionButton
							variant="success"
							icon={<CheckCircle2 size={14} aria-hidden="true" />}
							loading={
								decideMutation.isPending && decideMutation.variables?.decision === "approved"
							}
							disabled={decideMutation.isPending}
							onClick={() => decideMutation.mutate({ id: active.id, decision: "approved" })}
						>
							{t(locale, "approve")}
						</ActionButton>
						<ActionButton
							variant="danger"
							icon={<XCircle size={14} aria-hidden="true" />}
							loading={
								decideMutation.isPending && decideMutation.variables?.decision === "rejected"
							}
							disabled={decideMutation.isPending}
							onClick={() => decideMutation.mutate({ id: active.id, decision: "rejected" })}
						>
							{t(locale, "reject")}
						</ActionButton>
					</div>
				</div>
			)}
		</SlideDrawer>
	);
}
