# Spec 003 — Completitud de Runtime, Sandbox de SO, Fixtures y Refactorización Estructural (`specs/003-runtime-sandbox-features-and-refactor/spec.md`)

- **Estado:** Borrador (Propuesta para revisión / `/grill-me`)
- **Versión:** 0.1
- **Fecha:** 2026-12-25
- **Documentos rectores:** [constitution.md](../../constitution.md) · [architecture.md](../../architecture.md) · [Spec 001 (Baseline v0.1)](../001-mvp/spec.md) · [Spec 002 (Hardening & Design System)](../002-hardening-and-design-system/spec.md) · [Design System MASTER.md](../../design-system/v-flow/MASTER.md)

---

## 1. Objetivo y Diagnóstico del Estado Actual (Evidencia del Repo)

Con **Spec 001** y **Spec 002** cerradas y verificadas, V-Flow cuenta con una base sólida: los gates de Go (`go test -race`, `golangci-lint`), TypeScript/React (`tsc`, `biome`, `vitest`), Tauri 2 (`cargo check`), contract tests en todos los adaptadores CLI y `mock`, y cobertura de `internal/policy` al 100 %.

Sin embargo, una inspección directa del código actual revela **cuatro brechas estructurales** que impiden que todo el potencial de la arquitectura funcione de extremo a extremo en producción:

1. **Módulos "isla" desconectados del runtime en vivo:**
   - `policy.NewEngine`: las políticas persistidas en SQLite vía `PUT /api/v1/policies` se guardan y listan, pero nunca se cargan ni evalúan dinámicamente en `cmd/vflow/cli/daemon.go` ni en `internal/orchestrator/`.
   - `internal/scheduler`: define `MaxRetries`, `GateFallbackAgentSwitch` y `RunDAG`, pero no está importado fuera de sus propios tests; `NodeAgent` y `TaskRunner` ejecutan sin reintentos automáticos, sin fallback entre agentes y sin presupuesto de tokens/duración efectivo.
   - `adapters/hooks`: `Runner` y sus 8 eventos nativos (`before_plan`, `after_plan`, `before_task`, `after_task`, `before_tool`, `after_tool`, `before_integrate`, `on_failure`) no están cableados al ciclo de ejecución, ni `InspectExternalHooks` se expone en el flujo de Discovery.
   - `internal/context`: `ctxmgr.Manager` (con puertos `MemoryProvider` y `CodeIntelligenceProvider` etiquetados como `untrusted_context`) no está conectado en `internal/orchestrator/agent_node.go` ni en `task_runner.go`.
   - `adapters/mcp`: `mcp.Client` (stdio) existe y tiene tests unitarios, pero no está cableado en `daemon.go` ni expuesto por API/UI.

2. **Aislamiento de procesos sin sandbox de sistema operativo:**
   - `internal/security/sandbox.go` (`WorktreeProcessSandbox`) únicamente restringe `cmd.Dir`, valida symlinks dentro del worktree, aplica `clibase.FilterEnv` y asigna `Setpgid`. No existe aislamiento de filesystem ni de red a nivel de kernel (`bwrap`), por lo que un agente CLI o script de verificación puede leer rutas sensibles del usuario (`~/.ssh`, `~/.aws`, `~/.gnupg`) o abrir conexiones de red no declaradas.

3. **Brechas de fixtures y cobertura de pruebas:**
   - Paquetes críticos sin cobertura suficiente o en 0 %: `internal/client` (0.0 %), las 7 vistas de `apps/web/src/views/*` (0 tests unitarios/de componente), `apps/desktop/src-tauri/src/lib.rs` (sin suite `cargo test` para lógica IPC/parseo), `cmd/vflow/cli` (30.2 %), `internal/transport/http` (32.9 %) e `internal/tui` (36.9 %).
   - Alta duplicación de boilerplate creando bases SQLite temporales, repositorios Git (limpios, sucios o con ramas) y daemons de prueba en `test/e2e`, `test/integration`, `test/security` y tests de paquete.

4. **Deuda estructural y límites de modularidad (Constitución E2 < 400–500 líneas):**
   - Lógica duplicada entre `internal/orchestrator/agent_node.go` (279 líneas) y `internal/orchestrator/task_runner.go` (250 líneas): ambos repiten provisión de worktree, manejo de `ErrDirtyWorkingTree`, resolución de secretos, invocación de adaptador, streaming y cierre.
   - Fuga de frontera hexagonal en `cmd/vflow/cli/daemon_hooks.go` (403 líneas), que concentra reglas de aplicación y despacho de `OnDecide` dentro del paquete CLI.
   - Archivos por encima o al borde del límite de 400–500 líneas:
     - `apps/web/src/studio/DesignStudio.tsx` (**535 líneas** — única advertencia activa en `verify-task.sh`)
     - `apps/web/src/studio/AtomSections.tsx` (487 líneas)
     - `internal/storage/repo_meta.go` (463 líneas)
     - `apps/web/src/views/AgentsView.tsx` (460 líneas)
     - `apps/web/src/studio/OrganismSections.tsx` (454 líneas)
     - `apps/web/src/views/ProjectsView.tsx` (452 líneas)
     - `apps/web/src/views/TasksMonitorView.tsx` (450 líneas)
     - `packages/ui/src/components/DiffAndConsole.tsx` (444 líneas)
     - `apps/web/src/App.tsx` (435 líneas)
     - `apps/desktop/src-tauri/src/lib.rs` (427 líneas)
     - `adapters/agents/cliagent/adapters.go` (417 líneas)

---

## 2. Alcance

### 2.1 Mejoras de Runtime y Seguridad (Cerrar Islas + Hardening)

1. **Motor de Políticas Dinámico en Runtime:**
   - Cablear `policy.Engine` en `daemon` y `orchestrator` resolviendo en vivo las políticas persistidas en SQLite con precedencia estricta `Security (Capa 1) > Project (Capa 2) > Task (Capa 3) > Agent (Capa 4) > Global (Capa 5)`.
   - Garantizar que cambiar `autonomy_mode` (`manual`, `supervised`, `auto_limited`) o reglas en `SettingsAuditView` / `PUT /api/v1/policies` surta efecto inmediato en ejecuciones, gates de aprobación y herramientas MCP.
2. **Lifecycle Hooks Nativos y Descubrimiento de Hooks Externos:**
   - Conectar `adapters/hooks.Runner` en todo el ciclo de ejecución (`before_plan`, `after_plan`, `before_task`, `after_task`, `before_tool`, `after_tool`, `before_integrate`, `on_failure`), respetando `maxDepth = 3` y timeout de 10 s.
   - Integrar `hooks.InspectExternalHooks` en el escaneo de capacidades (`DiscoveryEngine`) para visibilizar en `CapabilityHub` los hooks de `.claude/`, `.gemini/`, `opencode.json` y `.vflow/hooks.json` en modo estrictamente solo lectura.
3. **Scheduler Real: Reintentos, Timeouts, Presupuestos y Fallback:**
   - Conectar `internal/scheduler` (o su política de ejecución) para aplicar `MaxRetries`, `TimeoutSeconds` efectivo tanto en `TaskRunner` como en `NodeAgent`, y límites configurables de presupuesto (`max_tokens`, `max_duration_seconds`).
   - Implementar el flujo real de `GateFallbackAgentSwitch`: cuando el agente asignado falla o no está disponible, solicitar aprobación humana (en modo `supervised`/`manual`) antes de conmutar al agente de respaldo configurado.
4. **Sandbox de Sistema Operativo (`BubblewrapSandbox` en Linux):**
   - Implementar `ExecutionSandbox` con `bwrap` en `internal/security/`: sistema raíz en solo lectura, escritura confinada al directorio del worktree y `/tmp` privado, `--unshare-net` por defecto salvo que el agente/MCP declare `network_required: true`, y ocultación explícita de `~/.ssh`, `~/.aws`, `~/.gnupg` y `~/.config/vflow/auth.token`.
   - Detectar disponibilidad de `bwrap` al arrancar el daemon; exponer el nivel de aislamiento activo (`bwrap` vs `worktree-process`) en `GET /api/v1/health` y en la barra/estado de la UI; soportar la política `require_os_sandbox` (modo *fail-closed* si `bwrap` no está disponible).

### 2.2 Nuevas Features (`Feats`)

1. **Cliente MCP Completo y Gobernable:**
   - Ampliar `adapters/mcp` con handshake JSON-RPC completo (`initialize` + `notifications/initialized`), sesiones `stdio` persistentes y transporte `Streamable HTTP` (restringido a servidores con `network_required: true` y autorización explícita).
   - Exponer registro, listado de herramientas e invocación controlada vía API (`GET/POST /api/v1/mcp/servers`, `GET /api/v1/mcp/servers/{id}/tools`, `POST /api/v1/mcp/invoke`) pasando siempre por `PolicyEngine` (`GateMCPToolAccess` para escritura/red) y etiquetando toda respuesta como `untrusted_context` (Constitución P5).
   - Añadir gestión visual de servidores MCP y sus allowlists de herramientas en `CapabilityHubView`.
2. **Contexto Inteligente con Adaptadores Engram y CodeGraph:**
   - Cablear `ctxmgr.Manager` en el ejecutor de runs para construir paquetes de contexto acotados en bytes antes de lanzar cada agente.
   - Implementar adaptadores opcionales reales para `MemoryProvider` (**Engram** local SQLite / MCP) y `CodeIntelligenceProvider` (**CodeGraph** / índice AST local), etiquetando todo fragmento recuperado como `untrusted_context` (P5).
3. **TUI Interactiva Completa (`internal/tui`):**
   - Añadir acciones de escritura y control faltantes en la TUI: crear tarea (`n`), lanzar y cancelar workflow/run (`r` / `x`), visor deslizable de diff y logs ANSI, y resolución guiada de gates `dirty_working_tree` (`allow_dirty_from_head` / `cancel`) y `daemon_crash_recovery` (`retry` / `inspect_and_integrate` / `discard`) enviando `chosen_option`.
4. **UX Guiada, Plantillas de Workflows, Telemetría Local y Búsqueda FTS5 (Web / Desktop):**
   - **Plantillas e importación/exportación:** catálogo inicial de plantillas en `WorkflowsView` (*TDD Feature*, *Bugfix + Verify*, *Multi-Agent Parallel Review*) y botones de importar/exportar YAML.
   - **Aprobaciones guiadas por `gate_type`:** adaptar `ApprovalDrawer` para mostrar acciones semánticas específicas según `payload.allowed_actions` y el tipo de gate (`integration`, `dirty_working_tree`, `daemon_crash_recovery`, `capability_quarantine`, `mcp_tool_access`, `fallback_agent_switch`).
   - **Telemetría local offline:** panel en `OverviewView` / `AgentsView` con consumo de tokens, duración media y tasa de éxito/verificación por agente y proyecto (calculado exclusivamente desde SQLite local, cumpliendo P1).
   - **Búsqueda global FTS5:** conectar `CommandPalette` (`Ctrl+K`) con un endpoint de búsqueda respaldado por `tasks_fts` (`GET /api/v1/search?q=...`) para saltar directo a tareas, workflows y proyectos.

### 2.3 Fixtures e Infraestructura de Pruebas (`Fixtures & QA`)

1. **Paquete compartido de Fixtures Go (`internal/testutil/`):**
   - Centralizar constructores deterministas y reutilizables: `NewTestDB`, `NewTempGitRepo` (presets `clean`, `dirty`, `branch`), `NewTestDaemon`, `StubCLIAgent`, `MockMCPServer` y `GoldenWorkflows`.
   - Migrar progresivamente `test/e2e`, `test/integration` y `test/security` para eliminar boilerplate repetido.
2. **Fixtures compartidos de Frontend y E2E (`packages/test-fixtures/`):**
   - Extraer y unificar los datos de `apps/web/src/studio/studioFixtures.ts`, escenarios de seed para Playwright (proyecto limpio, dirty tree, aprobación pendiente, verificación fallida, workflow paralelo en 2 waves, crash recovery interrumpido) y un `MockVFlowClient` tipado para tests rápidos con Vitest.
3. **Cierre de brechas de cobertura:**
   - Añadir tests de componente (Vitest + Testing Library) para las 7 vistas de `apps/web/src/views/`.
   - Añadir tests unitarios en `internal/client` (de 0.0 % a `≥ 75 %`).
   - Elevar cobertura en `internal/transport/http` (`≥ 70 %`), `cmd/vflow/cli` (`≥ 65 %`) e `internal/tui` (`≥ 70 %`).
   - Añadir suite `cargo test` en `apps/desktop/src-tauri/` cubriendo resolución de paths XDG, validación estricta de loopback en `VFLOW_DAEMON_URL`, parseo de `config.yaml` y lectura segura de `auth.token`.

### 2.4 Refactorizaciones Estructurales y Modularidad (`Refactors`)

1. **Unificar `RunExecutor` en el Orquestador:**
   - Consolidar la lógica duplicada entre `internal/orchestrator/agent_node.go` y `internal/orchestrator/task_runner.go` en un único componente `RunExecutor` que encapsule provisión de worktree, pausa por `ErrDirtyWorkingTree`, resolución de secretos, construcción de contexto, hooks, ejecución del adaptador, captura de diff y verificación.
2. **Restaurar la Frontera Hexagonal de `cmd/vflow/cli`:**
   - Extraer el ensamblaje de casos de uso y el despacho de `OnDecide` desde `cmd/vflow/cli/daemon_hooks.go` (403 líneas) hacia `internal/application/runtime.go` y `internal/application/approval_handler.go`, dejando `cmd/vflow/cli` exclusivamente como adaptador de línea de comandos.
3. **División de archivos por debajo de 400–450 líneas (Constitución E2):**
   - `apps/web/src/studio/DesignStudio.tsx` (535 → `< 300` líneas), `AtomSections.tsx` (487 → `< 350`) y `OrganismSections.tsx` (454 → `< 350`), eliminando el `[WARN] modularity-advisory` actual de `verify-task.sh` e integrando `studio/` al flujo limpio de `bun run check` y `bun run typecheck`.
   - `internal/storage/repo_meta.go` (463 líneas) → dividir en `repo_agents.go`, `repo_approvals.go` y `repo_events_audit.go`.
   - `apps/web/src/views/{AgentsView,ProjectsView,TasksMonitorView}.tsx` (450–460 líneas) → extraer hooks `useAgentsView.ts`, `useProjectsView.ts`, `useTasksMonitor.ts` y subcomponentes de detalle/modal.
   - `packages/ui/src/components/DiffAndConsole.tsx` (444 líneas) → dividir en `DiffViewer.tsx` y `AnsiLogConsole.tsx`.
   - `apps/web/src/App.tsx` (435 líneas) → extraer `useDaemonBootstrap.ts`, `AppSidebar.tsx` y `AppCommandPalette.tsx`.
   - `apps/desktop/src-tauri/src/lib.rs` (427 líneas) → dividir en módulos Rust `daemon.rs`, `commands.rs` y `lib.rs`.
   - `adapters/agents/cliagent/adapters.go` (417 líneas) → dividir en `providers.go` y `discovery.go`.
4. **Contratos, Migraciones y ADRs:**
   - Nueva migración versionada e inmutable `migrations/00004_spec003_runtime_mcp_telemetry.sql` (tabla `mcp_servers`, métricas/presupuesto por run y registro de sandbox usado).
   - Registrar decisiones formales en `docs/decisions/ADR-011-os-sandbox-bubblewrap.md` y `docs/decisions/ADR-012-mcp-runtime-and-context-providers.md`.

### 2.5 Fuera de Alcance en Spec 003 (Transferido a Spec 004+)

- Instaladores nativos y firma de binarios para macOS y Windows.
- Soporte completo de proyectos sin repositorio Git.
- Extensión dedicada de VS Code.
- Sincronización remota o multi-máquina entre daemons.
- Sandboxes basados en daemon Docker/OCI (reservado como backend alternativo posterior a `bwrap` en Linux).

---

## 3. Requisitos Funcionales (`FR-301` – `FR-316`)

| ID | Categoría | Requisito | Contratos / Módulos |
| --- | --- | --- | --- |
| **FR-301** | Mejora | `PolicyEngine` carga y evalúa en vivo las políticas de SQLite (`global` → `project` → `task`) sin reiniciar el daemon, gobernando modo de autonomía y aprobaciones obligatorias. | `internal/policy`, `internal/application`, `internal/orchestrator` |
| **FR-302** | Mejora | `adapters/hooks.Runner` dispara los 8 eventos nativos del ciclo de vida con límite de recursión y timeout; `DiscoveryEngine` reporta hooks externos en modo solo lectura. | `adapters/hooks`, `internal/capability`, `internal/orchestrator` |
| **FR-303** | Mejora | `TaskRunner` y `NodeAgent` aplican `MaxRetries`, `TimeoutSeconds`, presupuestos de ejecución (`max_tokens`, `max_duration_seconds`) y gate `GateFallbackAgentSwitch` con aprobación humana. | `internal/scheduler`, `internal/orchestrator` |
| **FR-304** | Mejora | `BubblewrapSandbox` implementa `ExecutionSandbox` en Linux aislando rootfs read-only, escritura al worktree, `--unshare-net` condicional y ocultación de credenciales del usuario; `GET /api/v1/health` reporta `sandbox_backend`. | `internal/security`, `packages/contracts/openapi.yaml` |
| **FR-305** | Feat | `adapters/mcp` soporta `initialize`, sesiones `stdio` y `Streamable HTTP` (si `network_required: true`), registro persistente y ejecución vía API gobernada por `GateMCPToolAccess` y etiqueta `untrusted_context`. | `adapters/mcp`, `migrations/00004_*`, `openapi.yaml` |
| **FR-306** | Feat | `ctxmgr.Manager` se integra al ejecutor de runs con adaptadores opcionales para **Engram** (`MemoryProvider`) y **CodeGraph** (`CodeIntelligenceProvider`) bajo presupuesto de bytes y etiqueta `untrusted_context`. | `internal/context`, `adapters/context/*`, `internal/orchestrator` |
| **FR-307** | Feat | La TUI permite crear tareas, lanzar/cancelar workflows y runs, inspeccionar diff/logs ANSI y resolver `dirty_working_tree` y `daemon_crash_recovery` con `chosen_option`. | `internal/tui` |
| **FR-308** | Feat | `WorkflowsView` incluye catálogo de plantillas e importar/exportar YAML; `ApprovalDrawer` renderiza acciones guiadas según `gate_type` y `allowed_actions`. | `apps/web/src/views/WorkflowsView.tsx`, `ApprovalDrawer.tsx` |
| **FR-309** | Feat | Dashboard de telemetría local en `OverviewView` / `AgentsView` (tokens, duración, tasa de éxito/verificación) y búsqueda global FTS5 (`GET /api/v1/search`) integrada en `CommandPalette`. | `internal/storage`, `openapi.yaml`, `apps/web/src/*` |
| **FR-310** | Fixture | `internal/testutil/` provee constructores compartidos (`NewTestDB`, `NewTempGitRepo`, `NewTestDaemon`, `StubCLIAgent`, `MockMCPServer`, `GoldenWorkflows`) adoptados por suites E2E/integración/seguridad. | `internal/testutil`, `test/*` |
| **FR-311** | Fixture | `packages/test-fixtures/` unifica fixtures de Design Studio, escenarios seed de Playwright y `MockVFlowClient` tipado para tests Vitest de vistas. | `packages/test-fixtures`, `apps/web/src/studio/*`, `test/e2e-ui/*` |
| **FR-312** | Fixture | Tests unitarios/de componente cubren las 7 vistas web (`apps/web/src/views/`), `internal/client` (`≥ 75 %`) y `apps/desktop/src-tauri` (`cargo test`). | `apps/web/src/views/*.test.tsx`, `internal/client`, `apps/desktop/src-tauri` |
| **FR-313** | Refactor | `RunExecutor` unifica la ejecución de runs compartida entre `agent_node.go` y `task_runner.go` eliminando la lógica duplicada. | `internal/orchestrator/run_executor.go` |
| **FR-314** | Refactor | `internal/application/runtime.go` y `approval_handler.go` absorben la orquestación de casos de uso y `OnDecide` fuera de `cmd/vflow/cli/daemon_hooks.go`. | `internal/application`, `cmd/vflow/cli` |
| **FR-315** | Refactor | Todos los archivos fuente de Go, TS/TSX (incluido `studio/`) y Rust quedan por debajo de 450 líneas mediante división por responsabilidad. | `studio/*`, `repo_meta.go`, `views/*`, `DiffAndConsole.tsx`, `App.tsx`, `lib.rs`, `adapters.go` |
| **FR-316** | Refactor | Migración inmutable `00004_spec003_runtime_mcp_telemetry.sql`, regeneración `sqlc`/`oapi-codegen`/`openapi-typescript` y redacción de `ADR-011` y `ADR-012`. | `migrations/`, `packages/contracts/`, `docs/decisions/` |

---

## 4. Requisitos No Funcionales y de Seguridad (`NFR-301` – `NFR-307`)

- **NFR-301 (Offline-First Esticto):** Todo el sistema, incluida la telemetría local, plantillas, búsqueda FTS5 y fixtures, opera 100 % offline sin dependencias externas ni telemetría saliente (P1).
- **NFR-302 (Fail-Closed en Sandbox y Políticas):** Si `require_os_sandbox` está activo y `bwrap` no está disponible o falla al iniciar, la ejecución se rechaza antes de lanzar procesos; ningún transporte MCP HTTP puede operar sin `network_required: true` y aprobación humana explícita (P5).
- **NFR-303 (Modularidad Verificable):** Cero advertencias en `[WARN] modularity-advisory` de `scripts/hooks/verify-task.sh` (ningún archivo fuente no generado supera 450–500 líneas, E2).
- **NFR-304 (Umbrales de Cobertura):** `internal/policy` = `100 %`, `internal/client` `≥ 75 %`, `internal/transport/http` `≥ 70 %`, `internal/tui` `≥ 70 %`, `cmd/vflow/cli` `≥ 65 %`, más tests de las 7 vistas web y `cargo test` en Rust.
- **NFR-305 (Contratos Primero e Inmutabilidad):** Todo endpoint o campo nuevo nace en `packages/contracts/openapi.yaml` y se regenera vía `make generate-contracts`; las migraciones `00001`–`00003` permanecen intocadas (E4, E5).
- **NFR-306 (Integridad de Prompt Injection):** Contexto recuperado de Engram, CodeGraph, archivos del repo o salidas MCP siempre viaja etiquetado como `untrusted_context` y jamás puede mutar políticas ni saltar gates (P5).
- **NFR-307 (Cero Regresiones):** `./scripts/hooks/verify-task.sh --force`, `cargo test` y `bun run test:e2e` deben finalizar en verde tras cada fase.

---

## 5. Criterios de Aceptación Verificables (`AC-301` – `AC-316`)

| ID | Criterio Verificable | Evidencia Requerida |
| --- | --- | --- |
| **AC-301** | Cambiar la política global a `manual` vía `PUT /api/v1/policies` pausa la siguiente ejecución de agente solicitando aprobación sin reiniciar `vflow daemon`. | Test de integración Go + Playwright E2E |
| **AC-302** | Hooks `before_task` / `after_task` / `on_failure` se ejecutan en orden real y una cadena recursiva > 3 niveles es rechazada sin colgar la ejecución. | Test unitario `orchestrator` + `hooks` |
| **AC-303** | Una tarea con `max_retries: 1` reintenta tras fallo transitorio; si el agente principal no está disponible y existe fallback, se crea aprobación `fallback_agent_switch`. | Test Go con `-race` en `scheduler`/`orchestrator` |
| **AC-304** | En Linux con `bwrap`, un comando ejecutado dentro de `BubblewrapSandbox` no puede escribir fuera del worktree, ni leer `~/.ssh`, ni acceder a red cuando `network_required: false`. | Suite `test/security/` (skip explícito solo si `bwrap` no está instalado en host, salvo con `require_os_sandbox=true` que debe fallar) |
| **AC-305** | Un servidor MCP `stdio` realiza handshake `initialize`, lista herramientas y su invocación de escritura exige `GateMCPToolAccess` y devuelve `trust_label: "untrusted_context"`. | Contract test MCP + test HTTP `api_flow` |
| **AC-306** | `RunExecutor` inyecta chunks de `ctxmgr.Manager` (local + Engram/CodeGraph mock o real) respetando el límite `maxBytes` y etiquetando todo fragmento recuperado como `untrusted_context`. | Test de integración `orchestrator` + `context` |
| **AC-307** | Desde la TUI se puede crear una tarea, lanzar un workflow, ver el diff de un run y resolver una aprobación `daemon_crash_recovery` eligiendo opción. | Tests `internal/tui` (`tea.Model`) |
| **AC-308** | En `WorkflowsView` se puede cargar una plantilla, exportar YAML e importar de nuevo sin pérdida; en `ApprovalDrawer` un gate `dirty_working_tree` muestra acciones `allow_dirty_from_head` y `cancel`. | Playwright E2E (`bun run test:e2e`) |
| **AC-309** | `CommandPalette` (`Ctrl+K`) devuelve resultados reales de tareas vía FTS5 y `OverviewView` muestra métricas agregadas de tokens/duración desde SQLite local. | Test API `/api/v1/search` + Vitest + Playwright E2E |
| **AC-310** | `internal/testutil` y `packages/test-fixtures` compilan y alimentan al menos las suites `test/e2e`, `test/security`, Vitest de vistas y `test/e2e-ui`. | `go test -race ./...` + `bun run test` |
| **AC-311** | Las 7 vistas de `apps/web/src/views/` cuentan con tests de componente en Vitest usando `MockVFlowClient` y pasan sin warnings de `act` ni `any`. | `bun run test` + `bun run typecheck` |
| **AC-312** | `internal/client` alcanza `≥ 75 %` de cobertura y `apps/desktop/src-tauri` pasa `cargo test` validando paths, loopback y parseo de configuración. | `go test -cover ./internal/client` + `cargo test` |
| **AC-313** | `agent_node.go` y `task_runner.go` delegan la ejecución común en `RunExecutor` sin duplicar provisión de worktree ni manejo de secretos/verificación. | Inspección de diff + `go test -race ./internal/orchestrator/...` |
| **AC-314** | `cmd/vflow/cli/daemon_hooks.go` queda reducido a wiring mínimo delegando `OnDecide` y casos de uso en `internal/application`. | `go test -race ./internal/application/... ./cmd/vflow/cli/...` |
| **AC-315** | Ningún archivo fuente no generado supera 450 líneas y `./scripts/hooks/verify-task.sh --force` pasa con cero `[WARN]` de modularidad. | Salida limpia de `verify-task.sh --force` |
| **AC-316** | `migrations/00004_*`, `openapi.yaml`, `sqlc` y `ADR-011`/`ADR-012` están sincronizados y validados sin modificar migraciones previas. | `make generate-contracts generate-sqlc` + `verify-task.sh --force` |

---

## 6. Orden Recomendado de Ejecución (Fases 3A – 3D)

1. **Fase 3A — Base Limpia, Fixtures y Refactor del Núcleo:**
   - Crear `internal/testutil/` y `packages/test-fixtures/`.
   - Unificar `RunExecutor` en `internal/orchestrator` y extraer `internal/application/runtime.go` + `approval_handler.go` desde `cmd/vflow/cli/daemon_hooks.go`.
   - Añadir migración `00004_spec003_runtime_mcp_telemetry.sql` y regenerar `sqlc`.

2. **Fase 3B — Cierre de Islas y Sandbox de SO:**
   - Cablear `PolicyEngine` dinámico desde SQLite, `hooks.Runner` y `scheduler` (reintentos, timeouts, presupuestos, `GateFallbackAgentSwitch`).
   - Implementar `BubblewrapSandbox`, detección en `/api/v1/health`, política `require_os_sandbox` y tests en `test/security/`.

3. **Fase 3C — Features de Alto Valor:**
   - Completar `adapters/mcp` (handshake + HTTP + endpoints API + UI en `CapabilityHubView`).
   - Integrar `ctxmgr.Manager` con adaptadores reales opcionales para **Engram** y **CodeGraph**.
   - Ampliar `internal/tui` con acciones interactivas completas y enriquecer `WorkflowsView` (plantillas/import-export), `ApprovalDrawer` (acciones por gate), telemetría local y búsqueda FTS5 en `CommandPalette`.

4. **Fase 3D — Modularidad, Cobertura y Cierre:**
   - Dividir los archivos > 400 líneas (`DesignStudio.tsx`, `AtomSections.tsx`, `OrganismSections.tsx`, `repo_meta.go`, `AgentsView.tsx`, `ProjectsView.tsx`, `TasksMonitorView.tsx`, `DiffAndConsole.tsx`, `App.tsx`, `lib.rs`, `adapters.go`).
   - Completar tests de las 7 vistas web, `internal/client`, `internal/transport/http`, `cmd/vflow/cli`, `internal/tui` y `cargo test` en Tauri.
   - Redactar `ADR-011` y `ADR-012` y ejecutar `./scripts/hooks/verify-task.sh --force` + `bun run test:e2e`.
