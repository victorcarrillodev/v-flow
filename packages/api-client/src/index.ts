import type { components } from "./gen/api-types.gen.js";

export type HealthResponse = components["schemas"]["HealthResponse"];
export type Project = components["schemas"]["Project"];
export type CreateProjectRequest = components["schemas"]["CreateProjectRequest"];
export type ProjectStatus = components["schemas"]["ProjectStatus"];
export type SaveProjectConfigResponse = components["schemas"]["SaveProjectConfigResponse"];
export type DirectoryEntry = components["schemas"]["DirectoryEntry"];
export type DirectoryListResponse = components["schemas"]["DirectoryListResponse"];
export type Agent = components["schemas"]["Agent"];
export type AgentHealthResponse = components["schemas"]["AgentHealthResponse"];
export type UpdateAgentConfigRequest = components["schemas"]["UpdateAgentConfigRequest"];
export type CreateGenericAgentRequest = components["schemas"]["CreateGenericAgentRequest"];
export type Capability = components["schemas"]["Capability"];
export type TrustCapabilityRequest = components["schemas"]["TrustCapabilityRequest"];
export type CapabilityBinding = components["schemas"]["CapabilityBinding"];
export type CreateCapabilityBindingRequest =
	components["schemas"]["CreateCapabilityBindingRequest"];
export type DiscoveryScanResponse = components["schemas"]["DiscoveryScanResponse"];
export type Workflow = components["schemas"]["Workflow"];
export type CreateWorkflowRequest = components["schemas"]["CreateWorkflowRequest"];
export type UpdateWorkflowRequest = components["schemas"]["UpdateWorkflowRequest"];
export type WorkflowValidationResponse = components["schemas"]["WorkflowValidationResponse"];
export type Execution = components["schemas"]["Execution"];
export type Task = components["schemas"]["Task"];
export type CreateTaskRequest = components["schemas"]["CreateTaskRequest"];
export type PlanTaskRequest = components["schemas"]["PlanTaskRequest"];
export type RunTaskRequest = components["schemas"]["RunTaskRequest"];
export type Run = components["schemas"]["Run"];
export type DiffReport = components["schemas"]["DiffReport"];
export type VerificationReport = components["schemas"]["VerificationReport"];
export type RequestIntegrationRequest = components["schemas"]["RequestIntegrationRequest"];
export type IntegrateRunRequest = components["schemas"]["IntegrateRunRequest"];
export type IntegrationResult = components["schemas"]["IntegrationResult"];
export type Approval = components["schemas"]["Approval"];
export type DecideApprovalRequest = components["schemas"]["DecideApprovalRequest"];
export type AuditLog = components["schemas"]["AuditLog"];
export type Policy = components["schemas"]["Policy"];
export type UpsertPolicyRequest = components["schemas"]["UpsertPolicyRequest"];
export type ApiErrorResponse = components["schemas"]["ErrorResponse"];

export interface DomainEvent {
	seq: number;
	id: string;
	timestamp: string;
	project_id?: string;
	execution_id?: string;
	task_id?: string;
	run_id?: string;
	actor: string;
	type: string;
	correlation_id?: string;
	payload?: Record<string, string>;
}

export interface VFlowClientOptions {
	baseUrl: string;
	token?: string;
	fetchImpl?: typeof fetch;
}

export class VFlowApiError extends Error {
	readonly status: number;
	readonly code: string;
	readonly correlationId?: string;

	constructor(status: number, body: ApiErrorResponse) {
		super(body.message || `HTTP ${status}`);
		this.name = "VFlowApiError";
		this.status = status;
		this.code = body.code;
		this.correlationId = body.correlation_id;
	}
}

export class VFlowClient {
	private baseUrl: string;
	private token?: string;
	private readonly fetchImpl: typeof fetch;

	constructor(options: VFlowClientOptions) {
		this.baseUrl = options.baseUrl.replace(/\/+$/, "");
		this.token = options.token;
		this.fetchImpl = options.fetchImpl ?? ((input, init) => globalThis.fetch(input, init));
	}

	configure(options: { baseUrl?: string; token?: string }): void {
		if (options.baseUrl !== undefined) {
			this.baseUrl = options.baseUrl.replace(/\/+$/, "");
		}
		if (options.token !== undefined) {
			this.token = options.token;
		}
	}

	async getHealth(): Promise<HealthResponse> {
		return this.request<HealthResponse>("GET", "/api/v1/health");
	}
	async listDirectories(dirPath?: string): Promise<DirectoryListResponse> {
		const qs = dirPath ? `?path=${encodeURIComponent(dirPath)}` : "";
		return this.request<DirectoryListResponse>("GET", `/api/v1/fs/directories${qs}`);
	}
	async listProjects(): Promise<Project[]> {
		return this.request<Project[]>("GET", "/api/v1/projects");
	}
	async createProject(body: CreateProjectRequest): Promise<Project> {
		return this.request<Project>("POST", "/api/v1/projects", body);
	}
	async deleteProject(id: string): Promise<void> {
		return this.request<void>("DELETE", `/api/v1/projects/${encodeURIComponent(id)}`);
	}
	async getProjectStatus(id: string): Promise<ProjectStatus> {
		return this.request<ProjectStatus>("GET", `/api/v1/projects/${encodeURIComponent(id)}/status`);
	}
	async saveProjectConfig(id: string, yamlContent: string): Promise<SaveProjectConfigResponse> {
		return this.request<SaveProjectConfigResponse>(
			"PUT",
			`/api/v1/projects/${encodeURIComponent(id)}/config`,
			{ yaml_content: yamlContent },
		);
	}
	async listAgents(): Promise<Agent[]> {
		return this.request<Agent[]>("GET", "/api/v1/agents");
	}
	async detectAgents(): Promise<Agent[]> {
		return this.request<Agent[]>("POST", "/api/v1/agents/detect");
	}
	async checkAgentHealth(id: string): Promise<AgentHealthResponse> {
		return this.request<AgentHealthResponse>(
			"POST",
			`/api/v1/agents/${encodeURIComponent(id)}/health`,
		);
	}
	async updateAgentConfig(id: string, body: UpdateAgentConfigRequest): Promise<Agent> {
		return this.request<Agent>("PUT", `/api/v1/agents/${encodeURIComponent(id)}/config`, body);
	}
	async createGenericAgent(body: CreateGenericAgentRequest): Promise<Agent> {
		return this.request<Agent>("POST", "/api/v1/agents/generic", body);
	}
	async listCapabilities(projectId?: string): Promise<Capability[]> {
		const qs = projectId ? `?project_id=${encodeURIComponent(projectId)}` : "";
		return this.request<Capability[]>("GET", `/api/v1/capabilities${qs}`);
	}
	async triggerDiscoveryScan(projectId: string): Promise<DiscoveryScanResponse> {
		return this.request<DiscoveryScanResponse>("POST", "/api/v1/discovery/scan", {
			project_id: projectId,
		});
	}
	async trustCapability(id: string, body: TrustCapabilityRequest): Promise<Capability> {
		return this.request<Capability>(
			"POST",
			`/api/v1/capabilities/${encodeURIComponent(id)}/trust`,
			body,
		);
	}
	async listCapabilityBindings(id: string): Promise<CapabilityBinding[]> {
		return this.request<CapabilityBinding[]>(
			"GET",
			`/api/v1/capabilities/${encodeURIComponent(id)}/bindings`,
		);
	}
	async createCapabilityBinding(
		id: string,
		body: CreateCapabilityBindingRequest,
	): Promise<CapabilityBinding> {
		return this.request<CapabilityBinding>(
			"POST",
			`/api/v1/capabilities/${encodeURIComponent(id)}/bindings`,
			body,
		);
	}
	async listWorkflows(projectId?: string): Promise<Workflow[]> {
		const qs = projectId ? `?project_id=${encodeURIComponent(projectId)}` : "";
		return this.request<Workflow[]>("GET", `/api/v1/workflows${qs}`);
	}
	async createWorkflow(body: CreateWorkflowRequest): Promise<Workflow> {
		return this.request<Workflow>("POST", "/api/v1/workflows", body);
	}
	async updateWorkflow(id: string, body: UpdateWorkflowRequest): Promise<Workflow> {
		return this.request<Workflow>("PUT", `/api/v1/workflows/${encodeURIComponent(id)}`, body);
	}
	async validateWorkflow(id: string): Promise<WorkflowValidationResponse> {
		return this.request<WorkflowValidationResponse>(
			"POST",
			`/api/v1/workflows/${encodeURIComponent(id)}/validate`,
		);
	}
	async runWorkflow(id: string, variables?: Record<string, string>): Promise<Execution> {
		return this.request<Execution>("POST", `/api/v1/workflows/${encodeURIComponent(id)}/run`, {
			variables,
		});
	}
	async listExecutions(projectId?: string): Promise<Execution[]> {
		const qs = projectId ? `?project_id=${encodeURIComponent(projectId)}` : "";
		return this.request<Execution[]>("GET", `/api/v1/executions${qs}`);
	}
	async cancelExecution(id: string): Promise<Execution> {
		return this.request<Execution>("POST", `/api/v1/executions/${encodeURIComponent(id)}/cancel`);
	}
	async resumeExecution(id: string): Promise<Execution> {
		return this.request<Execution>("POST", `/api/v1/executions/${encodeURIComponent(id)}/resume`);
	}
	async listTasks(params?: { projectId?: string; executionId?: string }): Promise<Task[]> {
		const query = new URLSearchParams();
		if (params?.projectId) query.set("project_id", params.projectId);
		if (params?.executionId) query.set("execution_id", params.executionId);
		const qs = query.toString();
		return this.request<Task[]>("GET", `/api/v1/tasks${qs ? `?${qs}` : ""}`);
	}
	async createTask(body: CreateTaskRequest): Promise<Task> {
		return this.request<Task>("POST", "/api/v1/tasks", body);
	}
	async planTask(id: string, body: PlanTaskRequest): Promise<Approval> {
		return this.request<Approval>("POST", `/api/v1/tasks/${encodeURIComponent(id)}/plan`, body);
	}
	async runTask(id: string, body?: RunTaskRequest): Promise<Run> {
		return this.request<Run>("POST", `/api/v1/tasks/${encodeURIComponent(id)}/run`, body ?? {});
	}
	async listRuns(params?: { taskId?: string; executionId?: string }): Promise<Run[]> {
		const query = new URLSearchParams();
		if (params?.taskId) query.set("task_id", params.taskId);
		if (params?.executionId) query.set("execution_id", params.executionId);
		const qs = query.toString();
		return this.request<Run[]>("GET", `/api/v1/runs${qs ? `?${qs}` : ""}`);
	}
	async cancelRun(id: string): Promise<Run> {
		return this.request<Run>("POST", `/api/v1/runs/${encodeURIComponent(id)}/cancel`);
	}
	async getRunDiff(id: string): Promise<DiffReport> {
		return this.request<DiffReport>("GET", `/api/v1/runs/${encodeURIComponent(id)}/diff`);
	}
	async getRunReport(id: string): Promise<VerificationReport> {
		return this.request<VerificationReport>("GET", `/api/v1/runs/${encodeURIComponent(id)}/report`);
	}
	async verifyRun(id: string): Promise<VerificationReport> {
		return this.request<VerificationReport>(
			"POST",
			`/api/v1/runs/${encodeURIComponent(id)}/verify`,
		);
	}
	async requestRunIntegration(id: string, body: RequestIntegrationRequest): Promise<Approval> {
		return this.request<Approval>(
			"POST",
			`/api/v1/runs/${encodeURIComponent(id)}/request-integration`,
			body,
		);
	}
	async integrateRun(id: string, body: IntegrateRunRequest): Promise<IntegrationResult> {
		return this.request<IntegrationResult>(
			"POST",
			`/api/v1/runs/${encodeURIComponent(id)}/integrate`,
			body,
		);
	}
	async listApprovals(status?: string): Promise<Approval[]> {
		const qs = status ? `?status=${encodeURIComponent(status)}` : "";
		return this.request<Approval[]>("GET", `/api/v1/approvals${qs}`);
	}
	async decideApproval(id: string, body: DecideApprovalRequest): Promise<Approval> {
		return this.request<Approval>(
			"POST",
			`/api/v1/approvals/${encodeURIComponent(id)}/decide`,
			body,
		);
	}
	async listPolicies(): Promise<Policy[]> {
		return this.request<Policy[]>("GET", "/api/v1/policies");
	}
	async upsertPolicy(body: UpsertPolicyRequest): Promise<Policy> {
		return this.request<Policy>("PUT", "/api/v1/policies", body);
	}
	async listAuditLogs(
		projectId?: string,
		limit?: number,
		filters?: { runId?: string; actor?: string; action?: string },
	): Promise<AuditLog[]> {
		const query = new URLSearchParams();
		if (projectId) query.set("project_id", projectId);
		if (filters?.runId) query.set("run_id", filters.runId);
		if (filters?.actor) query.set("actor", filters.actor);
		if (filters?.action) query.set("action", filters.action);
		if (limit !== undefined) query.set("limit", String(limit));
		const qs = query.toString();
		return this.request<AuditLog[]>("GET", `/api/v1/audit${qs ? `?${qs}` : ""}`);
	}

	buildEventsWebSocketUrl(afterSeq = 0): string {
		const wsBase = this.baseUrl.replace(/^http/i, "ws");
		const query = new URLSearchParams();
		if (afterSeq >= 0) query.set("after_seq", String(afterSeq));
		if (this.token) query.set("token", this.token);
		const qs = query.toString();
		return `${wsBase}/api/v1/events/ws${qs ? `?${qs}` : ""}`;
	}

	private async request<T>(
		method: string,
		path: string,
		body?: unknown,
		signal?: AbortSignal,
	): Promise<T> {
		const headers: Record<string, string> = { Accept: "application/json" };
		if (this.token) headers.Authorization = `Bearer ${this.token}`;
		if (method !== "GET" && method !== "HEAD" && method !== "OPTIONS") {
			headers["X-VFlow-CSRF"] = "1";
		}
		if (body !== undefined) headers["Content-Type"] = "application/json";

		const response = await this.fetchImpl(`${this.baseUrl}${path}`, {
			method,
			headers,
			body: body !== undefined ? JSON.stringify(body) : undefined,
			signal,
		});

		if (!response.ok) {
			let errBody: ApiErrorResponse = {
				code: `http_${response.status}`,
				message: response.statusText || "request failed",
			};
			try {
				const parsed: unknown = await response.json();
				if (isApiErrorResponse(parsed)) {
					errBody = parsed;
				} else if (typeof parsed === "object" && parsed !== null) {
					const rec = parsed as Record<string, unknown>;
					const msg =
						typeof rec.message === "string"
							? rec.message
							: typeof rec.error === "string"
								? rec.error
								: undefined;
					if (msg) {
						errBody = {
							code: typeof rec.code === "string" ? rec.code : `http_${response.status}`,
							message: msg,
						};
					}
				}
			} catch {
				// Keep fallback error body for non-JSON error responses.
			}
			throw new VFlowApiError(response.status, errBody);
		}

		if (response.status === 204) return undefined as T;
		try {
			return (await response.json()) as T;
		} catch {
			throw new VFlowApiError(response.status, {
				code: "invalid_json",
				message: "daemon returned invalid JSON response",
			});
		}
	}
}

function isApiErrorResponse(value: unknown): value is ApiErrorResponse {
	if (typeof value !== "object" || value === null) return false;
	const candidate = value as Record<string, unknown>;
	return typeof candidate.code === "string" && typeof candidate.message === "string";
}

export { EventStreamClient, type EventStreamState } from "./ws.js";
