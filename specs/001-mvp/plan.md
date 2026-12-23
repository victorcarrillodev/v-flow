# Plan Técnico de Implementación — V-Flow MVP (`specs/001-mvp/plan.md`)

- **Spec de referencia:** [spec.md](spec.md)
- **Arquitectura de referencia:** [architecture.md](../../architecture.md)
- **Constitución:** [constitution.md](../../constitution.md)

---

## 1. Estrategia de Construcción

Para evitar construir una UI ambiciosa sobre un motor inestable (riesgo señalado en la especificación original) y al mismo tiempo entregar rápido valor visual comprobable en **Tauri 2 Desktop**, el MVP se ejecuta en **7 fases incrementales por rebanadas verticales verificables**:

```mermaid
flowchart LR
    F0["Fase 0\nFundaciones y Toolchain"] --> F1["Fase 1\nDominio, SQLite y Contratos"]
    F1 --> F2["Fase 2\nCore Orchestrator, Agentes y Worktrees"]
    F2 --> F3["Fase 3\nCapability Hub, Policy, Security y Verification"]
    F3 --> F4["Fase 4\nCLI Cobra y TUI Bubble Tea"]
    F3 --> F5["Fase 5\nFrontend Mission Control, Desktop Tauri 2 y Web"]
    F5 --> F6["Fase 6\nWorkflow Designer 10 Nodos y Validación E2E"]
    F4 --> F6
```

> Nota: las Fases 4 (TUI) y 5 (Desktop/Web) consumen exactamente los mismos contratos OpenAPI/WS congelados desde la Fase 1 y estabilizados en la Fase 3, permitiendo avanzar con máxima limpieza y sin lógica duplicada.

---

## 2. Desglose Técnico por Fases

### Fase 0 — Fundaciones del Monorepo y Toolchain
- Inicializar `go.mod` (Go `>= 1.27`), `package.json` con **Bun workspaces**, `biome.json`, `sqlc.yaml`, `.golangci.yml`, `.gitignore` y `Makefile`.
- Verificar/instalar herramientas Go de desarrollo (`golangci-lint`, `sqlc`, `goose`, `oapi-codegen`) y dependencias Bun (`@biomejs/biome`, `openapi-typescript`, `vitest`).
- Configurar resolución de directorios XDG (`internal/config`) y logger estructurado (`slog`) con soporte de `correlation_id` y redacción de secretos.
- **Criterio de salida:** `vflow --version` compila, `go test -race ./...` y `bun run check` pasan en verde.

### Fase 1 — Dominio Puro, Persistencia SQLite y Contratos Contract-First
- **TDD en `internal/domain`:** entidades unificadas (`Project`, `Workflow`, `Execution`, `Task`, `TaskDependency`, `Run`, `Agent`, `Capability`, `CapabilityBinding`, `Workspace`, `VerificationReport`, `Policy`, `Approval`, `Event`, `AuditLog`), máquina de estados estricta y DAG Validator con detección de ciclos.
- **Migraciones Goose (`migrations/00001_initial_schema.sql`):** esquema completo con índices, FTS5 (`tasks_fts`, `events_fts`, `capabilities_fts`) y pragmas `WAL + foreign_keys=ON`.
- **Consultas `sqlc` (`internal/storage/`):** repositorios SQLite pure-Go (`modernc.org/sqlite`) + `ArtifactStore` en filesystem con hashes SHA-256.
- **Contratos (`packages/contracts/`):** `openapi.yaml` (OpenAPI 3.1) + JSON Schemas (`workflow.v1.schema.json`, `event.v1.schema.json`, `project-config.v1.schema.json`, `policy.v1.schema.json`) + pipeline de generación (`oapi-codegen` → Go y `openapi-typescript` → `packages/api-client`).
- **Transporte base (`internal/transport/`):** servidor HTTP en `127.0.0.1`, token local `0600`, validación `Origin`/CSRF, WebSocket `/api/v1/events/ws` con `seq` monotónico, replay `?after_seq=` y heartbeats.
- **Criterio de salida:** `vflow daemon` arranca, aplica migraciones, expone `/api/v1/health` autenticado y `packages/api-client` compila en TypeScript `strict: true`.

### Fase 2 — Orchestrator Core, Adaptadores de Agentes y Git Worktrees
- **Base CLI común (`adapters/agents/clibase`):** ejecución de subprocesos en `cwd`, env filtrado, streaming `stdout`/`stderr`, timeout, kill de process group y extracción *best-effort* de tokens/coste.
- **Adaptadores de agentes:** `MockAdapter` determinista (primero, para guiar pruebas E2E) + `claude`, `opencode`, `codex`, `gemini` y `generic-cli`, cada uno con sus contract tests.
- **Workspace Manager (`internal/workspace/`):** detección de Git, **Dirty Working Tree Guard** (pausa y pide decisión explícita), creación de worktree/branch por `Run`, captura de `git diff` estructurado e integración controlada (`merge`, `cherry-pick`, patch, rama PR).
- **Orchestrator, Workflow Engine y Scheduler (`internal/orchestrator/`, `internal/scheduler/`):**
  - Motor de los 10 tipos de nodos sobre `WorkflowSchema`.
  - Scheduler con `max_concurrency` configurable (default `2`), colas de tareas `ready` y gestión de fallback con solicitud de aprobación.
  - Planner en modo dual (manual + *Plan with Agent*).
  - Reconciliación segura tras crash al arrancar `vflow daemon` (ADR-006).
- **Criterio de salida:** E2E en Go con `MockAdapter` ejecuta un DAG paralelo de 2 tareas + 1 dependiente en worktrees reales, sobrevive a un reinicio simulado del daemon y produce diffs auditables.

### Fase 3 — Capability Hub Completo, Context Manager, Policy, Security y Verification Engine
- **Security (`internal/security/`):** `SecretStore` (`env://` + `libsecret` en Linux con fallback seguro), redactor automático en logs/Event Bus y puerto `ExecutionSandbox` (`WorktreeProcessSandbox`).
- **Policy & Audit (`internal/policy/`):** precedencia de 5 capas, modos de autonomía (`manual`, `supervised`, `auto_limited`), persistencia de `Approval` gates obligatorios y `AuditLog` inmutable.
- **Capability Hub (`internal/capability/` + `adapters/{mcp,hooks,tools}/`):**
  - Discovery Engine para los 5 ecosistemas y las 7 categorías con cálculo SHA-256 y cuarentena automática para recursos nuevos o modificados.
  - Compatibility Engine + Task Capability Resolver determinista.
  - Ejecutor de Hooks nativos del Core con límite de profundidad anti-recursión + lector seguro de hooks externos.
  - Cliente MCP (`stdio`/HTTP local) con conexión bajo demanda, inspección de tools/resources y allowlist con gate de aprobación para escritura/red.
- **Context Manager (`internal/context/`):** puertos `MemoryProvider` / `CodeIntelligenceProvider` + `LocalIndexProvider` etiquetando todo contenido recuperado como no confiable.
- **Verification Engine (`internal/verification/`):** autodetección de stack + borrador `.vflow/config.yaml`, runner determinista para los 7 niveles y generación de `VerificationReport`.
- **Criterio de salida:** Suite de pruebas de integración y seguridad (path traversal, command injection, prompt injection, cuarentena, fugas de secretos, precedencia de políticas) 100 % en verde.

### Fase 4 — CLI Automatizable (Cobra) y TUI Operativa (Bubble Tea)
- **CLI (`cmd/vflow/`):** comandos completos (`daemon`, `project`, `agents`, `capabilities`, `task`, `workflow`, `execution`, `approval`, `audit`, `web`, `tui`), arranque bajo demanda del daemon si el usuario lo solicita y salida `--json` para scripts.
- **TUI (`internal/tui/`):** aplicación Bubble Tea + Lipgloss estilo `lazygit`/`k9s`:
  - Navegación por teclado (`hjkl`, `Tab`, `1..6`, `/`, `?`) con barra de atajos contextual e i18n (`en`/`es`).
  - Vistas operativas: Projects, Executions/Tasks (con panel split de logs streaming en vivo y diff resumido), Approvals (aprobar/rechazar con detalle de riesgo), Agents, Capabilities (inspección y aprobar cuarentena) y Audit.
  - Acciones: lanzar tareas/workflows, cancelar runs, reanudar/descartar interrumpidos.
- **Criterio de salida:** Ciclo completo del MVP operable 100 % desde terminal vía `vflow` CLI y `vflow tui` sin abrir navegador ni escritorio.

### Fase 5 — Frontend Compartido "Engineering Mission Control", Desktop Tauri 2 y Web Local
- **Sistema visual (`packages/ui/`):** Tailwind CSS + shadcn/ui, tema oscuro por defecto + modo claro, paleta semántica de estados, tipografía sans + monospace, diccionario i18n (`en`/`es`), `Ctrl+K` Command Palette, stores Zustand y hooks TanStack Query + cliente WebSocket auto-reconectable (`packages/api-client/`).
- **Vistas compartidas (`apps/web/`):**
  1. `Overview` (KPIs, banner persistente de aprobaciones, ejecuciones activas, salud de agentes).
  2. `Projects & Workspaces` (registro de repos, selector de carpeta nativa en Tauri / ruta en Web, stack, dirty-tree alert, worktrees).
  3. `Tasks & Execution Monitor` (Kanban/lista + DAG en vivo, Timeline estructurado filtrable + pestaña consola ANSI cruda, Visor de Diffs unified/side-by-side con syntax highlighting, `VerificationReport` y botones Aprobar/Rechazar/Integrar).
  4. `Agents` (inventario, health check, capacidades, configuración).
  5. `Capability Hub` (7 categorías, origen, scope, cuarentena, diff de hash, matriz de compatibilidad, allowlist MCP).
  6. `Settings & Audit Log` (políticas, autonomía, budgets, secretos, idioma/tema, búsqueda en Audit Trail).
- **Shell Desktop Tauri 2 (`apps/desktop/`):** configuración Tauri 2 mínima (permisos mínimos de diálogo de carpetas y conexión a `127.0.0.1`), detección/conexión automática al daemon y empaquetado de `apps/web`.
- **Web local (`vflow web`):** sirve el mismo bundle compilado de `apps/web` desde el binario `vflow` en `127.0.0.1`.
- **Criterio de salida:** La app Desktop Tauri 2 arranca en Linux, conecta al daemon, ejecuta el ciclo completo de tareas y aprobaciones con `MockAdapter` y `vflow web` ofrece exactamente la misma UI en navegador.

### Fase 6 — Workflow Designer Completo (10 Nodos) y Validación E2E Integral
- **Adaptador de esquema (`packages/workflow-schema/`):** conversión bidireccional lossless entre `WorkflowSchema` (YAML/JSON del Core) y nodos/aristas de React Flow / XYFlow (preservando metadatos de layout por separado).
- **Workflow Designer (`apps/web/` — sección `Workflows`):**
  - Paleta drag-and-drop con los **10 nodos estándar** (`Trigger`, `Agent`, `Task`, `Condition`, `Parallel / Merge`, `Capability Resolver`, `Approval / Human Input`, `Verification`, `Git Operation`, `End`).
  - Canvas interactivo con minimap, zoom, auto-layout, conexiones validadas y visualización de estado en vivo durante ejecuciones.
  - Inspector lateral de propiedades del nodo + editor/vista sincronizada YAML + botón **Validate** (contra el Core) y **Run**.
- **Suite E2E y Hardening del MVP:**
  - Tests Playwright sobre la UI contra el daemon real + `MockAdapter`.
  - Prueba de paridad multimodal: crear workflow en Desktop → validar y ejecutar desde CLI y monitorear/aprobar en TUI.
  - Prueba de cierre de GUI con ejecución activa (AC-11) y crash recovery real del daemon (AC-12).
  - Auditoría de offline total y cero fugas de secretos (AC-13, AC-14).

---

## 3. Estrategia de Pruebas Obligatoria

| Nivel | Herramientas | Cobertura Obligatoria |
| --- | --- | --- |
| **Unit (TDD)** | `go test -race ./...`, `bun test` / Vitest | Máquina de estados, DAG/ciclos, precedencia 5 capas, Policy Engine, Capability Resolver, conversión `workflow-schema`. |
| **Contract** | Go contract test suite | Los 6 adaptadores de agentes (`mock`, `claude`, `opencode`, `codex`, `gemini`, `generic-cli`), cliente MCP y validación OpenAPI/JSON Schema. |
| **Integration** | `go test -race ./test/integration/...` | SQLite WAL + FTS5 + Goose, Git worktrees (incl. dirty tree e integración), Event Bus + reconexión WS, `libsecret` / `env://`. |
| **Security** | `go test -race ./test/security/...` | Path traversal, command injection, prompt injection en skills/MCP/contexto, cuarentena por cambio de hash, redacción de secretos, CSRF/Origin. |
| **E2E & Recovery** | Go E2E + Playwright | Ciclo completo AC-01..AC-14 offline con `MockAdapter`, paridad Desktop/Web/TUI/CLI y crash recovery real del daemon. |
