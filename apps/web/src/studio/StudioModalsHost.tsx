import {
	ActionButton,
	type CommandItem,
	CommandPalette,
	type Locale,
	ModalDialog,
	SlideDrawer,
	StatusBadge,
	Toaster,
	toast,
} from "@vflow/ui";
import { Palette, ShieldAlert, Sparkles } from "lucide-react";
import { DeleteProjectModal, DirectoryExplorerModal } from "../components/ProjectModals.js";
import { CreateTaskModal, IntegrateRunModal } from "../components/TaskModals.js";
import { MOCK_AGENTS, MOCK_APPROVALS, MOCK_DIRECTORIES, MOCK_PROJECTS } from "./studioFixtures.js";

export interface StudioModalsHostProps {
	locale: Locale;
	modalOpen: boolean;
	setModalOpen: (v: boolean) => void;
	drawerOpen: boolean;
	setDrawerOpen: (v: boolean) => void;
	dirModalOpen: boolean;
	setDirModalOpen: (v: boolean) => void;
	browsePath: string;
	setBrowsePath: (v: string) => void;
	deleteModalOpen: boolean;
	setDeleteModalOpen: (v: boolean) => void;
	taskModalOpen: boolean;
	setTaskModalOpen: (v: boolean) => void;
	taskProjId: string;
	setTaskProjId: (v: string) => void;
	taskTitle: string;
	setTaskTitle: (v: string) => void;
	taskAgent: string;
	setTaskAgent: (v: string) => void;
	taskPrompt: string;
	setTaskPrompt: (v: string) => void;
	integrateModalOpen: boolean;
	setIntegrateModalOpen: (v: boolean) => void;
	integrateMode: "merge" | "cherry_pick" | "patch" | "pr_branch";
	setIntegrateMode: (v: "merge" | "cherry_pick" | "patch" | "pr_branch") => void;
	integrateWithGate: boolean;
	integrateApprovalId: string;
	setIntegrateApprovalId: (v: string) => void;
	integrateTarget: string;
	setIntegrateTarget: (v: string) => void;
	paletteOpen: boolean;
	setPaletteOpen: (v: boolean) => void;
	paletteItems: CommandItem[];
}

export function StudioModalsHost({
	locale,
	modalOpen,
	setModalOpen,
	drawerOpen,
	setDrawerOpen,
	dirModalOpen,
	setDirModalOpen,
	browsePath,
	setBrowsePath,
	deleteModalOpen,
	setDeleteModalOpen,
	taskModalOpen,
	setTaskModalOpen,
	taskProjId,
	setTaskProjId,
	taskTitle,
	setTaskTitle,
	taskAgent,
	setTaskAgent,
	taskPrompt,
	setTaskPrompt,
	integrateModalOpen,
	setIntegrateModalOpen,
	integrateMode,
	setIntegrateMode,
	integrateWithGate,
	integrateApprovalId,
	setIntegrateApprovalId,
	integrateTarget,
	setIntegrateTarget,
	paletteOpen,
	setPaletteOpen,
	paletteItems,
}: StudioModalsHostProps) {
	return (
		<>
			<ModalDialog
				open={modalOpen}
				onOpenChange={setModalOpen}
				icon={<Palette size={15} />}
				title="ModalDialog en vivo"
				description="Comprueba el backdrop blur, sombra elevada, contraste y cierre con Escape."
			>
				<div className="flex flex-col gap-3 text-[15px]">
					<p className="m-0" style={{ color: "var(--vf-text-secondary)" }}>
						Todos los diálogos de V-Flow heredan automáticamente los tokens activos del Studio.
					</p>
					<div className="flex justify-end gap-2">
						<ActionButton onClick={() => setModalOpen(false)}>Cerrar</ActionButton>
						<ActionButton
							variant="primary"
							icon={<Sparkles size={13} />}
							onClick={() => {
								setModalOpen(false);
								toast.success("Acción confirmada desde ModalDialog");
							}}
						>
							Confirmar
						</ActionButton>
					</div>
				</div>
			</ModalDialog>

			<SlideDrawer
				open={drawerOpen}
				onOpenChange={setDrawerOpen}
				icon={<ShieldAlert size={15} />}
				tone="approval"
				title="SlideDrawer de Aprobación"
				description="Vista previa en tiempo real del cajón lateral de gates humanos."
			>
				<div className="flex flex-col gap-3 text-[15px]">
					<div className="vf-card p-3">
						<div className="flex items-center justify-between">
							<span className="vf-mono font-semibold">integration</span>
							<StatusBadge status="needs_approval" />
						</div>
						<p className="mt-2 mb-0" style={{ color: "var(--vf-text-secondary)" }}>
							Ejemplo de gate humano pendiente antes de integrar cambios en main.
						</p>
					</div>
					<ActionButton variant="success" onClick={() => setDrawerOpen(false)}>
						Cerrar Drawer
					</ActionButton>
				</div>
			</SlideDrawer>

			<DirectoryExplorerModal
				open={dirModalOpen}
				onOpenChange={setDirModalOpen}
				locale={locale}
				browsePath={browsePath}
				onBrowsePathChange={setBrowsePath}
				dirData={MOCK_DIRECTORIES}
				isLoading={false}
				error={null}
				onSelectFolder={(chosen) => toast.success(`Carpeta seleccionada: ${chosen}`)}
			/>

			<DeleteProjectModal
				open={deleteModalOpen}
				onClose={() => setDeleteModalOpen(false)}
				locale={locale}
				loading={false}
				onConfirm={() => {
					setDeleteModalOpen(false);
					toast.info("Confirmación simulada de DeleteProjectModal");
				}}
			/>

			<CreateTaskModal
				open={taskModalOpen}
				onOpenChange={setTaskModalOpen}
				locale={locale}
				projects={MOCK_PROJECTS}
				projectId={taskProjId}
				onProjectChange={setTaskProjId}
				agents={MOCK_AGENTS}
				title={taskTitle}
				onTitleChange={setTaskTitle}
				agentId={taskAgent}
				onAgentChange={setTaskAgent}
				prompt={taskPrompt}
				onPromptChange={setTaskPrompt}
				loading={false}
				onSubmit={() => {
					setTaskModalOpen(false);
					toast.success(`Tarea simulada: ${taskTitle}`);
				}}
			/>

			<IntegrateRunModal
				open={integrateModalOpen}
				onOpenChange={setIntegrateModalOpen}
				locale={locale}
				mode={integrateMode}
				onModeChange={setIntegrateMode}
				approvedGates={
					integrateWithGate
						? [MOCK_APPROVALS[1]].filter((x): x is NonNullable<typeof x> => Boolean(x))
						: []
				}
				approvalId={integrateApprovalId}
				onApprovalIdChange={setIntegrateApprovalId}
				targetBranch={integrateTarget}
				onTargetBranchChange={setIntegrateTarget}
				requestingApproval={false}
				onRequestApproval={() => toast.info("Gate de integración solicitado (simulado)")}
				integrating={false}
				onIntegrate={() => {
					setIntegrateModalOpen(false);
					toast.success(`Integración simulada (${integrateMode})`);
				}}
			/>

			<CommandPalette
				open={paletteOpen}
				onClose={() => setPaletteOpen(false)}
				items={paletteItems}
				placeholder="Saltar a cualquier sección del catálogo..."
			/>
			<Toaster />
		</>
	);
}
