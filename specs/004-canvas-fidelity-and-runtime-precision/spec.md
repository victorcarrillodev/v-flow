# Spec 004 — Fidelidad del Canvas, Adherencia de Parámetros en Runtime y Observabilidad de Errores (`specs/004-canvas-fidelity-and-runtime-precision/spec.md`)

- **Estado:** Borrador (Propuesta para implementación)
- **Versión:** 1.0
- **Fecha:** 2026-12-29
- **Documentos rectores:** [constitution.md](../../constitution.md) · [architecture.md](../../architecture.md) · [Spec 001 (Baseline v0.1)](../001-mvp/spec.md) · [Spec 002 (Hardening & Design System)](../002-hardening-and-design-system/spec.md) · [Spec 003 (Runtime, Sandbox & Refactor)](../003-runtime-sandbox-features-and-refactor/spec.md) · [Design System MASTER.md](../../design-system/v-flow/MASTER.md)

---

## 1. Objetivo y Diagnóstico Basado en Evidencia en Vivo

Esta especificación recoge **todos los errores y discrepancias reales** descubiertos durante la verificación de extremo a extremo en vivo ejecutada el `2026-12-29` sobre el **Workflow Designer (canvas de React Flow)** en Google Chrome headless vía Playwright, conectado a `vflow daemon` y `apps/web`:

| Escenario evaluado | Fidelidad Canvas → YAML | Precisión en runtime | Observación principal |
| --- | :---: | :---: | --- |
| **1. Flujo de 10 nodos desde cero (`param-echo`, rama `true`)** | **9/9 (100 %)** | **7/9 (77,8 %)** | Worktree aislado y salida JSON exactos; `approval.risk` y `verification.levels` fueron ignorados por el Core |
| **2. Enrutamiento condicional (rama `false`, `diff_files == 99`)** | — | **5/5 (100 %)** | Ejecución `succeeded` sin pausa, 0 aprobaciones, `approval-8` y `end-9` omitidos, `end-10` completado |
| **3. Flujo real LLM (`claude` CLI 2.1.358)** | — | **0/8 (0 %)** | Cuota externa agotada (`You've hit your weekly limit`); expuso truncado faltante en nodo `Agent` y error poco legible (`exit status 1`) |

### Hallazgos concretos con ubicación en el código

1. **Carrera de estado `savedId` en `Save → Validate` (`HTTP 400 Bad Request`):**
   - Ubicación: [`apps/web/src/views/useWorkflowEditor.ts`](../../apps/web/src/views/useWorkflowEditor.ts) (líneas 43–49).
   - Al guardar un workflow nuevo, `saveMutation.onSuccess` fija `savedId = wf.id` e invalida `["workflows"]`, pero el `useEffect` evalúa la caché obsoleta (aún sin el nuevo registro) y resetea `savedId` a `""`. Al pulsar `Validate` enseguida, `ensureSavedId()` ejecuta un segundo `POST /api/v1/workflows` y SQLite devuelve `400 UNIQUE constraint failed: workflows.project_id, workflows.name` (reproducido en los Escenarios 1 y 3).
2. **`approval.risk` hardcodeado a `"medium"` en runtime:**
   - Ubicación: [`internal/orchestrator/node_handlers.go`](../../internal/orchestrator/node_handlers.go) (línea 82).
   - Aunque el Inspector y el YAML persisten correctamente `risk: high` (o `low` / `critical`), el manejador del nodo `approval` siempre crea la aprobación con `RiskLevel: "medium"`.
3. **`verification.levels` ignorado en runtime:**
   - Ubicaciones: [`internal/orchestrator/node_handlers.go`](../../internal/orchestrator/node_handlers.go) (`execVerificationNode` ni siquiera recibe el `node`) y [`internal/verification/engine.go`](../../internal/verification/engine.go).
   - Configurar `levels: static` en el canvas y persistirlo en YAML no filtra los checks: `VerificationEngine` ejecuta **todos** los comandos declarados en `.vflow/config.yaml` (en la prueba corrió tanto `static-readme-check` como `unit-csv-check`).
4. **Solapamiento visual y bloqueo de *handles* en el Canvas:**
   - **Grilla inicial `addNode`:** [`apps/web/src/components/workflow/useWorkflowGraphState.ts`](../../apps/web/src/components/workflow/useWorkflowGraphState.ts) (líneas 93–97) usa un paso horizontal de `240px`, menor que el ancho real de `condition` (`min-w-[244px]`) y `approval` (`min-w-[232px]`). En la prueba se midieron 4 pares tocándose o solapándose (`condition-7 ↔ approval-8` con `-3px`), tapando físicamente el *handle* derecho e impidiendo arrastrar la conexión hasta separarlos manualmente.
   - **Tarjetas sin ancho máximo:** [`apps/web/src/components/workflow/ExecutionGovernanceNodes.tsx`](../../apps/web/src/components/workflow/ExecutionGovernanceNodes.tsx) y [`ControlNodes.tsx`](../../apps/web/src/components/workflow/ControlNodes.tsx) definen `min-w-*` sin `max-w-*`. Un prompt largo en un nodo `Agent` ensancha la tarjeta muy por encima de `COL_PITCH = 304`, provocando que `Auto-layout` dibuje nodos vecinos encima.
   - **`Auto-layout` con nodos desconectados:** [`packages/workflow-schema/src/converter.ts`](../../packages/workflow-schema/src/converter.ts) asigna `level = 0, col = 0` a todo nodo sin aristas entrantes, apilando todos los nodos nuevos en una sola columna vertical y encogiendo los *handles* al aplicar `fitView`.
5. **Error de consola React por estilos inline conflictivos (`border` + `borderTop`):**
   - Ubicación: [`apps/web/src/components/workflow/ExecutionGovernanceNodes.tsx`](../../apps/web/src/components/workflow/ExecutionGovernanceNodes.tsx) (líneas 46–47).
   - React emite `error` en consola durante re-renders al mezclar el shorthand `border` con `borderTop` en el mismo objeto `style` (`Updating border borderTop`).
6. **Observabilidad incompleta en el editor y adaptadores CLI:**
   - `node.skipped` se mapea a `"cancelled"` en [`apps/web/src/views/useWorkflowEditor.ts`](../../apps/web/src/views/useWorkflowEditor.ts) (línea 84) en lugar de un estado visual `skipped` propio.
   - El banner superior del editor (`feedback`) permanece congelado en `Execution <id>: running` aunque la ejecución ya haya pasado a `succeeded`, `failed`, `cancelled` o `paused`.
   - [`adapters/agents/clibase/runner.go`](../../adapters/agents/clibase/runner.go) devuelve únicamente `"exit status 1"` en `Run.ErrorMsg` / `Execution.ErrorMsg` sin extraer mensajes legibles de salidas JSON estructuradas (ej. `stream-json` de `claude`: `"You've hit your weekly limit..."`) ni de `stderr`.
7. **`cwd` heredado en `cliagent.Detect`:**
   - Ubicación: [`adapters/agents/cliagent/adapters.go`](../../adapters/agents/cliagent/adapters.go).
   - Al ejecutar `<binary> --version` para detectar agentes (`generic-cli`), el proceso hereda el directorio de trabajo del daemon (`REPO_ROOT`), permitiendo que un binario mal comportado o sin soporte de `--version` escriba archivos accidentales en el repositorio del usuario (reproducido cuando `param-echo-agent.sh --version` creó `output/report.json` en la raíz del repo).

---

## 2. Alcance

### 2.1 Incluido en Spec 004 (`In-Scope`)

1. Sincronización atómica de `savedId` y caché de TanStack Query al crear/actualizar workflows desde el canvas.
2. Adherencia estricta en backend para `approval.risk` y `verification.levels` (validación en dominio + ejecución real en orquestador y motor de verificación).
3. Geometría determinista del Canvas: `max-w` y truncado en las 10 siluetas de nodos, paso inicial no solapable en `addNode` y rejilla balanceada en `computeAutoLayout` para nodos desconectados.
4. Eliminación del conflicto React `border` / `borderTop`.
5. Estado visual y clave i18n `skipped` (`en`/`es`), banner reactivo de estado de ejecución en el editor conectado a eventos WebSocket y extracción redactada de mensajes de error de agentes CLI (`stdout` JSON / `stderr`).
6. Aislamiento del directorio de trabajo (`cmd.Dir`) en `cliagent.Detect` usando un directorio temporal descartable.
7. Pruebas de regresión automatizadas (Go TDD, Vitest y Playwright E2E) que cubran cada corrección con cero errores de consola.

### 2.2 Fuera de Alcance en Spec 004 (Permanece en Spec 003)

- Sandbox de sistema operativo (`BubblewrapSandbox` / `bwrap`) y política `require_os_sandbox`.
- Cliente MCP HTTP completo y gestión visual de allowlists en `CapabilityHubView`.
- Adaptadores reales para **Engram** y **CodeGraph** en `ContextManager`.
- Acciones de escritura interactivas en la TUI (`internal/tui`).
- Refactorizaciones estructurales amplias (> 500 líneas) como la división de `cmd/vflow/cli/daemon_hooks.go` o `DesignStudio.tsx`.
- Plantillas de workflows, búsqueda global FTS5 y dashboard de telemetría local.

---

## 3. Requisitos Funcionales (`FR-401` – `FR-409`)

| ID | Área | Requisito | Módulos / Archivos |
| --- | --- | --- | --- |
| **FR-401** | Estado Editor | `saveMutation.onSuccess` debe actualizar inmediatamente la caché de TanStack Query (`["workflows", activeProjectId]`) o impedir que el `useEffect` de limpieza resetee `savedId` mientras `workflowsQ.isFetching` sea `true` o el workflow recién guardado aún no esté reflejado en la caché. Pulsar `Save → Validate` o `Save → Run` en un workflow nuevo debe emitir `PUT` o reutilizar `savedId` sin generar un segundo `POST` ni `400 UNIQUE constraint`. | `apps/web/src/views/useWorkflowEditor.ts` |
| **FR-402** | Runtime / Governance | Validar en `internal/domain/dag.go` que `approval.config.risk`, si está presente, pertenezca a `{"low", "medium", "high", "critical"}`. En `internal/orchestrator/node_handlers.go`, propagar `node.Config["risk"]` a `Approval.RiskLevel` con fallback a `"medium"` cuando no se especifique. | `internal/domain/dag.go`, `internal/orchestrator/node_handlers.go` |
| **FR-403** | Runtime / Verificación | Propagar `node.Config["levels"]` (lista separada por comas) desde `execVerificationNode` hacia `VerificationEngine` respetando la frontera hexagonal en `internal/domain/ports.go`. Cuando `levels` esté vacío, ejecutar todos los checks de `.vflow/config.yaml` (compatibilidad total). Cuando `levels` esté definido, filtrar `CheckSpec` por coincidencia exacta normalizada (trim + lowercase). Si ningún check coincide con los niveles solicitados, registrar explícitamente un resultado determinista (`skipped`/`partial` o error de validación documentado) sin ejecutar niveles no autorizados. | `internal/domain/ports.go`, `internal/orchestrator/node_handlers.go`, `internal/verification/engine.go` |
| **FR-404** | Canvas Geometry | (a) Establecer ancho máximo acotado (`max-w-[268px]`, coherente con `COL_PITCH = 304`) con truncado (`truncate` / `line-clamp-2` + `break-words`) en las tarjetas de las 10 siluetas de nodos, garantizando que prompts largos en `Agent` nunca desborden hacia columnas vecinas. (b) Aumentar el paso de colocación inicial en `addNode` a `>= 320px` horizontal y `>= 152px` vertical. (c) En `computeAutoLayout`, cuando un componente contenga nodos desconectados sin aristas, distribuirlos en una rejilla balanceada en lugar de apilarlos en una sola columna vertical. | `apps/web/src/components/workflow/ExecutionGovernanceNodes.tsx`, `apps/web/src/components/workflow/ControlNodes.tsx`, `apps/web/src/components/workflow/useWorkflowGraphState.ts`, `packages/workflow-schema/src/converter.ts` |
| **FR-405** | Calidad UI | Reemplazar el uso simultáneo de `border` y `borderTop` en `ExecutionGovernanceNodes.tsx` por propiedades individuales (`borderTop`, `borderRight`, `borderBottom`, `borderLeft`), eliminando el error/warning de consola de React durante re-renders. | `apps/web/src/components/workflow/ExecutionGovernanceNodes.tsx` |
| **FR-406** | Observabilidad UI | (a) Soportar el estado visual `skipped` en `StatusBadge` con claves i18n (`en: "skipped"`, `es: "omitido"`) y mapear `node.skipped → "skipped"` en lugar de `"cancelled"`. (b) Rastrear `activeExecutionId` en `useWorkflowEditor.ts` y actualizar el banner de estado reactivamente ante eventos WebSocket `execution.completed`, `execution.failed`, `execution.cancelled` y `approval.requested` (sin quedarse congelado en `running`). | `packages/ui/src/i18n.ts`, `packages/ui/src/components/*` (badge/status), `apps/web/src/views/useWorkflowEditor.ts` |
| **FR-407** | Errores CLI | En `adapters/agents/clibase/runner.go`, cuando el subproceso termine con error y sin cancelación/timeout, extraer un resumen legible (acotado a `400 bytes` y siempre redactado con `SecretRedactor`) desde: (1) JSON estructurado en `stdout` (`result`, `error.message` o `message` cuando `is_error == true` o `terminal_reason == "api_error"`), o (2) últimas líneas no vacías de `stderr`. Propagar el mensaje formateado a `Run.ErrorMsg` y `Execution.ErrorMsg` preservando el código de salida. | `adapters/agents/clibase/runner.go`, `internal/orchestrator/agent_node.go` |
| **FR-408** | Seguridad / Detección | En `adapters/agents/cliagent/adapters.go`, ejecutar la sonda `--version` de `Detect` con `cmd.Dir` apuntando a un directorio temporal aislado (`os.MkdirTemp` eliminado con `defer os.RemoveAll`) para evitar cualquier escritura accidental en el árbol de trabajo del daemon o del repositorio del usuario. | `adapters/agents/cliagent/adapters.go` |
| **FR-409** | Regresión Automatizada | Añadir pruebas que blinden todos los fixes: (a) TDD Go en `domain`, `orchestrator`, `verification`, `clibase` y `cliagent`; (b) Vitest en `packages/workflow-schema` (rejilla desconectada), `packages/ui` (`StatusBadge` `skipped`) y `apps/web` (`Save → Validate` sin carrera de `savedId`, prompt largo con ancho acotado, banner terminal); (c) escenario Playwright en `test/e2e-ui/` validando drag-to-connect sin solapamientos, adherencia real de `approval.risk: high` y `verification.levels: static`, y `consoleErrors === []`. | `internal/*/*_test.go`, `adapters/agents/*/*_test.go`, `packages/workflow-schema/src/*.test.ts`, `apps/web/src/**/*.test.tsx`, `test/e2e-ui/*` |

---

## 4. Requisitos No Funcionales y Restricciones (`NFR-401` – `NFR-405`)

- **NFR-401 (Fronteras Hexagonales):** `internal/domain` permanece puro y no importa paquetes de SQLite, HTTP, WebSocket, Git CLI ni `os/exec`.
- **NFR-402 (Redacción de Secretos — Constitución P5):** Todo texto extraído de `stdout`/`stderr` de un agente CLI para poblar `Run.ErrorMsg` o `Execution.ErrorMsg` pasa obligatoriamente por `SecretRedactor` antes de persistirse o emitirse en eventos.
- **NFR-403 (Compatibilidad Hacia Atrás):** Los workflows YAML existentes que omitan `approval.config.risk` o `verification.config.levels` mantienen exactamente su comportamiento actual (`medium` y ejecución de todos los checks configurados en `.vflow/config.yaml`).
- **NFR-404 (Cero Errores en Consola Web):** La suite Playwright debe finalizar con `consoleErrors == []`, `pageErrors == []`, `badResponses == []` y `failedWebSockets == []`.
- **NFR-405 (Modularidad y Gates):** Todos los archivos modificados se mantienen por debajo de 450 líneas y la entrega cierra con `./scripts/hooks/verify-task.sh --force` en estado **`APPROVED`**.

---

## 5. Criterios de Aceptación Verificables (`AC-401` – `AC-409`)

| ID | Criterio Verificable | Evidencia Requerida |
| --- | --- | --- |
| **AC-401** | Crear un workflow nuevo en el canvas, pulsar `Save` y acto seguido `Validate` devuelve `Valid (N nodes)` en el primer intento con **0** respuestas `400 UNIQUE constraint` y conserva el mismo ID al pulsar `Run`. | Test Vitest `useWorkflowEditor` + Playwright E2E |
| **AC-402** | Un nodo `approval` con `risk: high` (o `critical` / `low`) produce una aprobación persistida y renderizada en `ApprovalDrawer` con ese mismo `risk_level`; un valor inválido es rechazado por `ValidateWorkflow`. | Test Go `domain` + `orchestrator` + captura/assert Playwright |
| **AC-403** | Con `.vflow/config.yaml` definiendo checks `static` y `unit`, un nodo `verification` con `levels: static` ejecuta **exclusivamente** el check `static`; sin `levels`, ejecuta ambos; un nivel sin coincidencias no ejecuta checks no solicitados. | Test Go `verification` + `orchestrator` + Playwright E2E |
| **AC-404** | Al agregar 10 nodos secuenciales desde la paleta (incluidos `condition` y `approval`), ningún par de tarjetas se solapa (`0` colisiones de bounding box). Un nodo `Agent` con prompt de 400 caracteres mantiene ancho `<= 268px` y no invade nodos vecinos tras `Auto-layout`. Nodos sin aristas se distribuyen en múltiples columnas al ejecutar `Auto-layout`. | Test Vitest `converter.test.ts` + Playwright E2E + captura visual |
| **AC-405** | Renderizar y seleccionar un nodo `Agent` no emite el warning/error `Updating border borderTop` en la consola del navegador. | Playwright E2E (`consoleErrors == []`) |
| **AC-406** | Un nodo omitido por rama `false` muestra el badge semántico `skipped` (`omitido` en `es`) y el banner superior del editor transiciona automáticamente de `running` a `succeeded` / `failed` / `cancelled` / `paused` al recibir el evento WebSocket correspondiente. | Test Vitest + Playwright E2E |
| **AC-407** | Cuando un CLI falla con JSON `stream-json` (simulando cuota agotada) o mensaje en `stderr` incluyendo un token secreto ficticio, `Run.ErrorMsg` contiene el motivo legible truncado a `<= 400 bytes` y con el secreto redactado. | Test Go `clibase` + `orchestrator` |
| **AC-408** | Ejecutar `cliagent.Detect` sobre un binario `generic-cli` que intenta crear un archivo en `.` deja el directorio del daemon/repo intacto y limpia el directorio temporal usado en la sonda. | Test Go `cliagent` |
| **AC-409** | `go test -race ./...`, `bun run typecheck`, `bun run check`, `bun run test`, `bun run test:e2e` y `./scripts/hooks/verify-task.sh --force` pasan en verde. | Salida real de comandos |

---

## 6. Orden Recomendado de Ejecución (Fases 4A – 4C)

1. **Fase 4A — Backend Core y Adaptadores (TDD):**
   - Implementar `FR-402` (`approval.risk` validado y propagado), `FR-403` (`verification.levels` filtrado respetando `internal/domain/ports.go`), `FR-407` (extracción y redacción de errores en `clibase`) y `FR-408` (`cmd.Dir` temporal en `cliagent.Detect`) con sus pruebas unitarias y de contrato.
2. **Fase 4B — Frontend Workflow Designer y UI:**
   - Implementar `FR-401` (sincronización de `savedId` en `useWorkflowEditor.ts`), `FR-404` (`max-w`, truncado, paso `addNode` y rejilla desconectada en `computeAutoLayout`), `FR-405` (fix `border` / `borderTop`) y `FR-406` (estado `skipped` + i18n + banner reactivo).
3. **Fase 4C — Suite de Regresión E2E y Cierre:**
   - Implementar `FR-409` en Vitest y `test/e2e-ui/`, ejecutar verificación completa (`go test -race ./...`, `bun run typecheck`, `bun run check`, `bun run test`, `bun run test:e2e`, `./scripts/hooks/verify-task.sh --force`) y validar visualmente las capturas actualizadas del canvas.
