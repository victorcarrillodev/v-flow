import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast, tStatus } from "@vflow/ui";
import {
	type NodeCatalogEntry,
	type NodeType,
	parseWorkflowYAML,
	type RFEdge,
	type RFNode,
	type RFNodeData,
	reactFlowToWorkflow,
	serializeWorkflowYAML,
} from "@vflow/workflow-schema";
import type { Node } from "@xyflow/react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { DEFAULT_WORKFLOW } from "../components/WorkflowPanels.js";
import { useWorkflowGraphState } from "../components/workflow/useWorkflowGraphState.js";
import { apiClient, useAppStore } from "../store/appStore.js";

export function useWorkflowEditor() {
	const qc = useQueryClient();
	const { locale, selectedProjectId, liveEvents, openApprovalDrawer } = useAppStore();
	const [wfName, setWfName] = useState(DEFAULT_WORKFLOW.name);
	const [showYAML, setShowYAML] = useState(false);
	const [yamlText, setYamlText] = useState(() => serializeWorkflowYAML(DEFAULT_WORKFLOW));
	const [yamlDirty, setYamlDirty] = useState(false);
	const [dirty, setDirty] = useState(false);
	const [feedback, setFeedback] = useState("");
	const [savedId, setSavedId] = useState("");
	const [fitViewVersion, setFitViewVersion] = useState(0);

	const bumpFitView = useCallback(() => {
		setFitViewVersion((v) => v + 1);
	}, []);

	const projectsQ = useQuery({ queryKey: ["projects"], queryFn: () => apiClient.listProjects() });
	const agentsQ = useQuery({ queryKey: ["agents"], queryFn: () => apiClient.listAgents() });
	const activeProjectId = selectedProjectId || projectsQ.data?.[0]?.id || "";
	const workflowsQ = useQuery({
		queryKey: ["workflows", activeProjectId],
		queryFn: () => apiClient.listWorkflows(activeProjectId || undefined),
	});

	// Reset savedId if user switches to a project that does not own the currently loaded workflow.
	useEffect(() => {
		if (!savedId || !workflowsQ.isSuccess) return;
		if (!(workflowsQ.data ?? []).some((w) => w.id === savedId)) {
			setSavedId("");
		}
	}, [activeProjectId, savedId, workflowsQ.data, workflowsQ.isSuccess]);

	const syncYAMLFromGraph = useCallback(
		(nextNodes: Node<RFNodeData>[], nextEdges: RFEdge[], nextName = wfName) => {
			const schema = reactFlowToWorkflow(nextNodes as unknown as RFNode[], nextEdges, {
				name: nextName,
			});
			setYamlText(serializeWorkflowYAML(schema));
			setYamlDirty(false);
			setDirty(true);
		},
		[wfName],
	);

	const graph = useWorkflowGraphState({
		initialSchema: DEFAULT_WORKFLOW,
		initialSelectedNodeId: "",
		onGraphMutated: useCallback(
			(nextNodes: Node<RFNodeData>[], nextEdges: RFEdge[]) => {
				syncYAMLFromGraph(nextNodes, nextEdges);
			},
			[syncYAMLFromGraph],
		),
	});

	const liveNodeStatus = useMemo(() => {
		const map: Record<string, string> = {};
		for (let i = liveEvents.length - 1; i >= 0; i--) {
			const evt = liveEvents[i];
			if (!evt) continue;
			if (activeProjectId && evt.project_id && evt.project_id !== activeProjectId) continue;
			const nid = evt.payload?.node_id;
			if (!nid) continue;
			if (evt.type === "node.started") map[nid] = "running";
			else if (evt.type === "node.completed") map[nid] = "succeeded";
			else if (evt.type === "node.skipped") map[nid] = "cancelled";
			else if (evt.type === "execution.failed") map[nid] = "failed";
		}
		return map;
	}, [activeProjectId, liveEvents]);

	const renderedNodes = useMemo(
		() =>
			graph.nodes.map((n) => ({
				...n,
				data: { ...n.data, runStatus: liveNodeStatus[n.id] ?? n.data.runStatus },
			})),
		[graph.nodes, liveNodeStatus],
	);

	const updateYamlText = useCallback((nextText: string) => {
		setYamlText(nextText);
		setYamlDirty(true);
		setDirty(true);
	}, []);

	const addNodeAt = (entry: NodeCatalogEntry, x?: number, y?: number) => {
		graph.addNode(entry.type, x !== undefined && y !== undefined ? { x, y } : undefined);
	};

	const onDropNodeType = (nodeType: NodeType, position: { x: number; y: number }) => {
		graph.addNode(nodeType, { x: position.x - 80, y: position.y - 24 });
	};

	const loadSavedWorkflow = (id: string) => {
		const wf = (workflowsQ.data ?? []).find((w) => w.id === id);
		if (!wf) return;
		try {
			const parsed = parseWorkflowYAML(wf.definition_yaml);
			setSavedId(wf.id);
			setWfName(wf.name);
			graph.loadSchema(parsed);
			setYamlText(wf.definition_yaml);
			setYamlDirty(false);
			setDirty(false);
			setFeedback(`Loaded workflow ${wf.name}`);
			bumpFitView();
		} catch (err) {
			toast.error(err instanceof Error ? err.message : "Failed to parse workflow YAML");
		}
	};

	const handleAutoLayout = () => {
		graph.applyAutoLayout({ name: wfName });
		bumpFitView();
	};

	const applyYAML = () => {
		try {
			const parsed = parseWorkflowYAML(yamlText);
			setWfName(parsed.name);
			graph.loadSchema(parsed);
			setYamlDirty(false);
			setDirty(true);
			setFeedback("YAML synced to canvas.");
			bumpFitView();
		} catch (err) {
			const msg = err instanceof Error ? err.message : "Invalid YAML";
			setFeedback(msg);
			toast.error(msg);
		}
	};

	const saveMutation = useMutation({
		mutationFn: async () => {
			let yaml = yamlText;
			let nameToSave = wfName;
			if (yamlDirty) {
				const parsed = parseWorkflowYAML(yamlText);
				nameToSave = parsed.name;
				setWfName(parsed.name);
				graph.loadSchema(parsed);
				setYamlDirty(false);
			} else {
				const schema = reactFlowToWorkflow(graph.nodes as unknown as RFNode[], graph.edges, {
					name: wfName,
				});
				yaml = serializeWorkflowYAML(schema);
				setYamlText(yaml);
			}
			if (savedId) {
				return apiClient.updateWorkflow(savedId, { name: nameToSave, definition_yaml: yaml });
			}
			return apiClient.createWorkflow({
				project_id: activeProjectId,
				name: nameToSave,
				definition_yaml: yaml,
			});
		},
		onSuccess: (wf) => {
			setSavedId(wf.id);
			setDirty(false);
			setYamlDirty(false);
			setFeedback(`Saved workflow ${wf.id}`);
			toast.success(`Saved workflow ${wf.name}`);
			void qc.invalidateQueries({ queryKey: ["workflows"] });
		},
		onError: (err) => {
			const msg = err instanceof Error ? err.message : "Save failed";
			setFeedback(msg);
			toast.error(msg);
		},
	});

	const ensureSavedId = async () =>
		!savedId || dirty ? (await saveMutation.mutateAsync()).id : savedId;

	const validateMutation = useMutation({
		mutationFn: async () => apiClient.validateWorkflow(await ensureSavedId()),
		onSuccess: (res) => {
			const msg = res.valid ? `Valid (${res.order?.length ?? 0} nodes)` : `Invalid: ${res.error}`;
			setFeedback(msg);
			if (res.valid) toast.success(msg);
			else toast.error(msg);
		},
		onError: (err) => toast.error(err instanceof Error ? err.message : "Validation failed"),
	});

	const runMutation = useMutation({
		mutationFn: async () => apiClient.runWorkflow(await ensureSavedId()),
		onSuccess: (ex) => {
			const msg = `Execution ${ex.id.slice(0, 8)}: ${tStatus(locale, ex.status)}`;
			setFeedback(msg);
			toast.success(msg);
			void qc.invalidateQueries({ queryKey: ["executions"] });
			void qc.invalidateQueries({ queryKey: ["approvals"] });
			if (ex.status === "paused") openApprovalDrawer(null);
		},
		onError: (err) => {
			const msg = err instanceof Error ? err.message : "Run failed";
			setFeedback(msg);
			toast.error(msg);
		},
	});

	const resetNewWorkflow = () => {
		setSavedId("");
		setWfName(DEFAULT_WORKFLOW.name);
		graph.loadSchema(DEFAULT_WORKFLOW, undefined, "");
		setYamlText(serializeWorkflowYAML(DEFAULT_WORKFLOW));
		setYamlDirty(false);
		setDirty(false);
		setFeedback("");
		bumpFitView();
	};

	return {
		...graph,
		renderedNodes,
		fitViewVersion,
		wfName,
		setWfName,
		showYAML,
		setShowYAML,
		yamlText,
		setYamlText: updateYamlText,
		yamlDirty,
		dirty,
		setDirty,
		feedback,
		savedId,
		activeProjectId,
		agents: agentsQ.data ?? [],
		workflows: workflowsQ.data ?? [],
		syncYAMLFromGraph,
		addNodeAt,
		onDropNodeType,
		loadSavedWorkflow,
		handleAutoLayout,
		applyYAML,
		saveMutation,
		validateMutation,
		runMutation,
		resetNewWorkflow,
	};
}
