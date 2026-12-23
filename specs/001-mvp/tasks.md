# Tareas del MVP (`specs/001-mvp/tasks.md`)

> Checklist accionable y ordenada de implementación para [spec.md](spec.md) y [plan.md](plan.md).
> Cada tarea debe cerrarse respetando [constitution.md](../../constitution.md) y las verificaciones de [AGENTS.md](../../AGENTS.md).

---

## Fase 0 — Fundaciones del Monorepo y Toolchain
- [x] **T0.1** Inicializar repositorio Git (si aún no está inicializado), `.gitignore`, `go.mod`, `package.json` (Bun workspaces), `biome.json`, `.golangci.yml`, `sqlc.yaml` y `Makefile` con targets canónicos (`generate-contracts`, `generate-sqlc`, `migrate-up`, `test`, `lint`, `build`).
- [x] **T0.2** Instalar y verificar herramientas de desarrollo faltantes (`golangci-lint`, `sqlc`, `goose`, `oapi-codegen` y paquetes Bun `@biomejs/biome`, `openapi-typescript`, `vitest`).
- [x] **T0.3** Crear estructura base del binario único `cmd/vflow/` (Cobra root command, `--version`, subcomandos base), resolución de rutas XDG (`internal/config/`) y logger estructurado `slog` con `correlation_id`.
- [x] **T0.4** Validar smoke build inicial (`go build ./cmd/vflow`, `go test -race ./...`, `bun run check`).

## Fase 1 — Dominio Puro, SQLite y Contratos Contract-First
- [x] **T1.1** (TDD) Implementar entidades puras y máquina de estados estricta en `internal/domain/` (`Project`, `Workflow`, `Execution`, `Task`, `TaskDependency`, `Run`, `Agent`, `Capability`, `Workspace`, `VerificationReport`, `Policy`, `Approval`, `Event`, `AuditLog`).
- [x] **T1.2** (TDD) Implementar `DAGValidator` (detección de ciclos, orden topológico, validación de los 10 tipos de nodos de `Workflow`) en `internal/domain/`.
- [x] **T1.3** Definir `packages/contracts/openapi.yaml` (OpenAPI 3.1) y JSON Schemas (`workflow.v1.schema.json`, `event.v1.schema.json`, `project-config.v1.schema.json`, `policy.v1.schema.json`).
- [x] **T1.4** Configurar y ejecutar generación automática de contratos: `oapi-codegen` → `internal/transport/http/gen/` y `openapi-typescript` → `packages/api-client/src/gen/`.
- [x] **T1.5** Crear migración inicial inmutable Goose (`migrations/00001_initial_schema.sql`) con tablas normalizadas, índices y tablas FTS5 (`tasks_fts`, `events_fts`, `capabilities_fts`).
- [x] **T1.6** Implementar queries tipadas con `sqlc` en `internal/storage/queries/`, driver `modernc.org/sqlite` (`WAL + foreign_keys=ON`), `ArtifactStore` en filesystem (SHA-256) y tests de integración SQLite.
- [x] **T1.7** Implementar `EventBus` persistente con secuencia monotónica `seq`, `internal/transport/` (HTTP REST en `127.0.0.1`, token local `0600`, validación `Origin`/CSRF) y WebSocket `/api/v1/events/ws` con replay `?after_seq=` y heartbeats.

## Fase 2 — Orchestrator Core, Adaptadores de Agentes y Worktrees
- [x] **T2.1** Implementar base compartida de ejecución CLI (`adapters/agents/clibase`) con `cwd`, env filtrado, streaming línea a línea, timeouts, kill de process group y parser *best-effort* de tokens/coste.
- [x] **T2.2** Implementar `MockAdapter` determinista (edición real en worktree, streaming, simulación de fallos/timeouts/métricas) + suite de contract tests reutilizable para cualquier `AgentAdapter`.
- [x] **T2.3** Implementar adaptadores reales sobre `clibase` con sus contract tests: `claude`, `opencode`, `codex`, `gemini` y `generic-cli`, más `AgentRegistry` (`Detect`, `HealthCheck`, catálogo en SQLite).
- [x] **T2.4** Implementar `WorkspaceManager` (`internal/workspace/`): detección Git, **Dirty Working Tree Guard** (pausa con solicitud de decisión explícita), creación de worktree/branch por `Run`, generación de diff estructurado e integración controlada (`merge`, `cherry-pick`, patch, rama PR).
- [x] **T2.5** Implementar `Scheduler` (`max_concurrency` configurable, default `2`, gestión de reintentos y fallback con gate de aprobación) y `WorkflowEngine` (soporte completo de los 10 tipos de nodos).
- [x] **T2.6** Implementar `Planner` en modo dual (creación manual/plantilla + *"Plan with Agent"* con validación JSON Schema del borrador).
- [x] **T2.7** Implementar rutina de **recuperación segura tras crash** en el arranque de `vflow daemon` (`running`/`verifying` → `interrupted` + `needs_approval` preservando worktree y diff) con test de integración dedicado.

## Fase 3 — Capability Hub, Context Manager, Policy, Security y Verification
- [x] **T3.1** Implementar `internal/security/`: `SecretStore` (`env://` + `libsecret` en Linux con fallback seguro), redactor automático de secretos para logs/eventos y puerto `ExecutionSandbox` (`WorktreeProcessSandbox`).
- [x] **T3.2** (TDD) Implementar `PolicyEngine` (precedencia de 5 capas, modos `manual`/`supervised`/`auto_limited`, los 5 gates de aprobación obligatorios) y servicio de `AuditLog` inmutable.
- [x] **T3.3** Implementar `DiscoveryEngine` y `CapabilityRegistry` (`internal/capability/`) escaneando los 5 ecosistemas para las 7 categorías (`Skill`, `Project Skill`, `Hook`, `MCP`, `Rule`, `Tool`, `Extension`), cálculo SHA-256 y cuarentena automática ante recurso nuevo o modificado.
- [x] **T3.4** Implementar `CompatibilityEngine` y `TaskCapabilityResolver` determinista con tests de precedencia y compatibilidad por agente.
- [x] **T3.5** Implementar `adapters/hooks/` (hooks nativos del Core con límite anti-recursión + adaptadores de lectura para hooks externos) y `adapters/mcp/` (conexión bajo demanda `stdio`/HTTP local, inspección de tools/resources, allowlist y aprobación para escritura/red).
- [x] **T3.6** Implementar `ContextManager` (`internal/context/`) con puertos `MemoryProvider` / `CodeIntelligenceProvider` y `LocalIndexProvider` (árbol, stack, archivos clave, git status/diff, FTS5, etiquetado `untrusted_context`).
- [x] **T3.7** Implementar `VerificationEngine` (`internal/verification/`): autodetección de stack + generador de borrador `.vflow/config.yaml`, runner determinista para los 7 niveles y persistencia de `VerificationReport`.
- [x] **T3.8** Ejecutar suite de **Security Tests** (`test/security/`): path traversal, command injection, prompt injection, evasión de cuarentena, fugas de secretos y validación CSRF/Origin.

## Fase 4 — CLI Automatizable (Cobra) y TUI Operativa (Bubble Tea)
- [x] **T4.1** Completar comandos CLI en `cmd/vflow/` (`daemon`, `project`, `agents`, `capabilities`, `task`, `workflow`, `execution`, `approval`, `audit`, `web`, `tui`) conectados vía cliente HTTP/WS del Core, con soporte `--json` y arranque opcional bajo demanda del daemon.
- [x] **T4.2** Implementar arquitectura base de `vflow tui` (`internal/tui/`): cliente REST + WS reconectable, tema oscuro Lipgloss con paleta semántica de estados, sistema i18n (`en`/`es`), navegación `hjkl`/`Tab`/`1..6` y barra contextual de atajos.
- [x] **T4.3** Implementar paneles operativos de la TUI: Projects, Executions/Tasks (split con logs streaming en vivo y diff resumido), Approvals (aprobar/rechazar con detalle de riesgo), Agents, Capabilities (inspección y aprobar cuarentena) y Audit.
- [x] **T4.4** Añadir acciones interactivas en TUI (crear/lanzar tareas o workflows, cancelar runs, resolver dirty tree y recuperación tras crash) y pruebas de modelos Bubble Tea.

## Fase 5 — Frontend Compartido "Engineering Mission Control", Desktop Tauri 2 y Web
- [x] **T5.1** Configurar `packages/api-client/` (cliente tipado REST + gestor WebSocket con `after_seq` y reconexión) y `packages/ui/` (Tailwind CSS, shadcn/ui, tema oscuro "Engineering Mission Control" + toggle modo claro, i18n `en`/`es`, `Ctrl+K` Command Palette).
- [x] **T5.2** Crear `apps/web/` (React + TypeScript `strict: true` + Vite + Zustand + TanStack Query) con shell de navegación de las 7 secciones y banner persistente de aprobaciones pendientes.
- [x] **T5.3** Implementar vistas: `Overview`, `Projects & Workspaces` (incl. gestión de dirty tree) y `Agents` (salud, capacidades, configuración).
- [x] **T5.4** Implementar vista `Tasks & Execution Monitor`: Kanban/lista + DAG en vivo, **Timeline estructurado filtrable** + **consola ANSI cruda**, **Visor de Diffs** (unified y side-by-side con syntax highlighting y árbol de archivos), panel de `VerificationReport` y controles de Aprobar/Rechazar/Integrar.
- [x] **T5.5** Implementar vistas `Capability Hub` (7 categorías, origen/scope, cuarentena, diff de hash, matriz de compatibilidad, allowlist MCP) y `Settings & Audit Log` (políticas, autonomía, budgets, secretos, tema/idioma, búsqueda de auditoría).
- [x] **T5.6** Inicializar `apps/desktop/` con **Tauri 2** (shell Rust mínimo, permisos mínimos de diálogo de carpetas y conexión a `127.0.0.1`, envolviendo `apps/web`) y conectar subcomando `vflow web` para servir el mismo bundle en navegador.

## Fase 6 — Workflow Designer (10 Nodos) y Validación E2E Integral
- [x] **T6.1** (TDD) Implementar `packages/workflow-schema/`: conversión bidireccional lossless `WorkflowSchema (YAML/JSON) <-> React Flow Graph` preservando layout separado y sin filtrar tipos visuales al Core.
- [x] **T6.2** Implementar vista `Workflows` (**Workflow Designer con React Flow / XYFlow**): paleta drag-and-drop con los **10 tipos de nodos**, canvas interactivo (minimap, zoom, auto-layout, estado en vivo), inspector lateral de propiedades, sincronización bidireccional YAML, validación contra Core y botón Run.
- [x] **T6.3** Implementar suite E2E integral (`test/e2e/` + Playwright) verificando **AC-01 a AC-14** al 100 % offline con `MockAdapter`:
  - Paridad multimodal (crear workflow en Desktop → ejecutar en CLI → monitorear y aprobar en TUI).
  - Cierre de Desktop/Web sin detener ejecuciones activas (AC-11).
  - Crash recovery real del daemon con preservación de worktree/diff (AC-12).
  - Verificación final de cero secretos en plano y calidad (`go test -race ./...`, `golangci-lint`, `bun run typecheck`, `bun run check`, `cargo check`).
