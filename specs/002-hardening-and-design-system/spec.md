# Spec 002 — Estabilización, Hardening y Sistema de Diseño (`specs/002-hardening-and-design-system/spec.md`)

- **Estado:** Completada y verificada
- **Versión:** 1.0
- **Fecha:** 2026-12-23
- **Documentos rectores:** [constitution.md](../../constitution.md) · [architecture.md](../../architecture.md) · [Spec 001 (Baseline v0.1)](../001-mvp/spec.md) · [Design System MASTER.md](../../design-system/v-flow/MASTER.md)

---

## 1. Objetivo y Contexto

Cerrar de forma real y auditable todas las brechas críticas detectadas en la auditoría de **Baseline v0.1** (2026-12-23) y establecer el estándar oficial estético y de experiencia UI/UX (**"Engineering Mission Control"**) impulsado por tokens de 3 capas, `shadcn/ui` (Radix UI), tipografía 100 % offline y pruebas automatizadas reales con **Playwright E2E + regresión visual**.

Esta especificación consolida las **13 decisiones confirmadas (Q1–Q13)** del usuario y reemplaza los supuestos no verificados de Spec 001 por criterios de aceptación comprobables contra el daemon real en ejecución.

---

## 2. Alcance

### 2.1 Incluido en Spec 002 (In-Scope)

1. **Desbloqueo inmediato y confiabilidad del cliente (Desktop Tauri 2 + Web):**
   - Reparar `VFlowClient` (`fetch` ligado a `globalThis` para eliminar `TypeError: Illegal invocation`).
   - Reparar Tailwind v4 (`@source "../../../packages/ui/src";` en `apps/web/src/index.css`) y eliminar errores de consola (`/favicon.ico` + StrictMode WS warning).
   - Selector nativo de carpetas en Tauri Desktop (`tauri-plugin-dialog`) y explorador/autocompletado de directorios locales vía daemon en navegador Web, con validación inmediata de repositorio Git.
   - Estandarizar feedback obligatorio: banner global de conexión/reintento del daemon, toasts + errores inline enfocables, skeletons estables, empty states accionables y Drawer/Modal dedicado de Aprobaciones.
2. **Endurecimiento del Core, Orquestador, Agentes y Seguridad (Constitución P3/P4/P5/P6):**
   - `RunWorkflow` verdaderamente asíncrono sobre contexto de daemon (no `rctx` HTTP), con cancelación real de `Execution` y `Run` (`CancelExec` / `CancelRun` conectados en `daemon.go`).
   - `OnDecide` conectado + persistencia de checkpoints de workflow para reanudar ejecuciones pausadas, aprobar planes (`planner.ApprovePlan`), resolver crash recovery (`recovery.ResolveInterruptedRun`), aprobar cuarentena de capabilities y resolver dirty trees.
   - Eliminación del backdoor `auto_continue_test: "true"` en `NodeApproval`.
   - Aislamiento de worktrees por `Run` en waves paralelas y persistencia inmediata de `run.WorkspaceID`.
   - `VerificationEngine` leyendo checks reales de `.vflow/config.yaml`, ejecutándolos dentro de `WorktreeProcessSandbox` con env filtrado y salida redactada; `execAgentNode` deja de marcar `succeeded` antes de verificar (Constitución P4).
   - Cableado en `daemon.go` de `PolicyEngine`, `AuditService`, `TaskCapabilityResolver`, `SecretStore` + `Redactor` en todos los sinks (`AuditLog`, `ArtifactStore`, `runs.agent_summary`/`error_msg`, logs de verificación), y guardias `CanTransition*`.
   - Corrección del deadlock en `Scheduler.RunDAG` cuando falla una tarea padre en un DAG multi-tarea.
   - Soporte real de agentes CLI (`cliagent.Detect`/`HealthCheck` validando exit code `0` y mostrando error real, búsqueda ampliada en rutas de usuario fuera de login shell, `binary_path` editable preservando `config_json`, registro de `generic-cli`, e inyección explícita y segura de secretos `env://`/`libsecret` sin romper `FilterEnv`).
   - Hardening de seguridad: `WorkspaceManager.Integrate` validando `GateType`/`RunID`/`ProjectID`/`TargetBranch`/árbol principal limpio + audit log; `CaptureDiff` con `-uall`; `vflow web` restringido a loopback y protección `X-VFlow-CSRF`; `DiscoveryEngine` bloqueando symlinks fuera del repo y hasheando todos los archivos del skill; paginación de replay WebSocket sin pérdida (>500 eventos); validación de `req.Body == nil` en `CreateCapabilityBinding` y `UpsertPolicy`.
3. **Sistema de Diseño Oficial "Engineering Mission Control" (`design-system/v-flow/`):**
   - Dirección estética **Linear / Raycast Precision Dark** (`#0B0D10` / `#11151B` / `#181D25`, bordes `1px`, acento `#38BDF8`, ámbar destacado para aprobaciones, cero glassmorphism pesado).
   - Tokens de 3 capas (`primitive → semantic → component`) en `tokens.json` y `tokens.css`.
   - Tipografía 100 % offline: `IBM Plex Sans` + `JetBrains Mono` empaquetadas localmente (WOFF2 / `@fontsource`) + `tabular-nums`.
   - Primitivos accesibles de **`shadcn/ui` (Radix UI)** en `packages/ui` (`Dialog`, `Drawer/Sheet`, `Command`, `Popover`, `Tabs`, `Select`, `Tooltip`, `Toast`, `DropdownMenu`).
   - **App Shell denso (`8/10`):** Topbar compacta (`44px`, selector global de proyecto, estado daemon/WS, contador de aprobaciones, `Ctrl+K`), Sidebar colapsable (`220px` / rail `56px` en `< 1120px`) y Command Palette operativo con acciones reales.
   - **100 % i18n (`es`/`en`)** sin cadenas incrustadas + persistencia en `localStorage` (`theme`, `locale`, `selectedProjectId`, `sidebarCollapsed`) + **WCAG 2.2 AA (`≥ 4.5:1` en oscuro y claro, `focus-visible`, `prefers-reduced-motion`)**.
4. **Paridad Funcional de las 7 Vistas + Críticos de CLI y TUI:**
   - Completar flujos faltantes en `Overview`, `Projects & Workspaces`, `Agents`, `Capability Hub`, `Settings & Audit Log`.
   - Elevar **Workflows Designer** (drag-and-drop real, workflows guardados, `colorMode` sincronizado, condiciones en aristas, estado en vivo por nodo, IDs únicos, YAML sincronizado) y **Tasks & Execution Monitor** (Crear tarea, Plan with Agent, Verify, Integrate, Cancel, Timeline filtrable, Consola ANSI cronológica con colores reales, Diff Viewer con números de línea, árbol navegable, side-by-side alineado y syntax highlighting).
   - **CLI:** añadir grupo completo `vflow run` (7 subcomandos: `list`, `get`, `cancel`, `diff`, `report`, `verify`, `integrate`), `--option` en `approval approve/reject`, `--var` en `workflow run`.
   - **TUI:** corregir bug de seguridad al aprobar/confiar con filtro activo, conectar WebSocket real con reconexión y mostrar errores HTTP del snapshot.
5. **Validación E2E Real y Regresión Visual:**
   - Reescribir `test/e2e/mvp_e2e_test.go` sin backdoors para cubrir AC-01 a AC-14 reales (incluyendo AC-11 desconexión durante run activo y AC-12 crash recovery con worktree y diff).
   - Instalar `@playwright/test` (`bun run test:e2e`) con suite offline contra `vflow daemon` + `MockAdapter`: flujos funcionales, cero errores de consola, accesibilidad básica de teclado/foco y capturas visuales en oscuro/claro (`960×640` y `1360×860`).

### 2.2 Fuera de Alcance en Spec 002 (Transferido a Spec 003+)

- Cliente MCP HTTP/externo completo con handshake avanzado y ejecutor de hooks externos completos (en Spec 002 solo se mantiene el núcleo de seguridad/allowlist existente sin ampliar transportes MCP).
- Adaptadores reales para **Engram** y **CodeGraph**.
- Sandboxes activos de SO/contenedor (`bwrap`, Docker).
- Acciones interactivas avanzadas dentro de la TUI (crear tareas, lanzar workflows, diff completo, resolución interactiva de dirty tree/crash recovery).
- Proyectos sin Git, instaladores nativos macOS/Windows y extensión de VS Code.
- Referencias externas de `mobbin` MCP (se avanza con `ui-ux-pro-max`, `design-system`, `ui-styling`, `frontend-design` y `playwright`).

---

## 3. Requisitos Funcionales (`FR-201` – `FR-216`)

| ID | Área | Requisito | Contratos OpenAPI / API |
| --- | --- | --- | --- |
| **FR-201** | Cliente API | `VFlowClient` funciona sin errores `Illegal invocation` en navegadores/Tauri, expone todos los endpoints v1 (`deleteProject`, `planTask`, `cancelRun`, `listCapabilityBindings`, `createCapabilityBinding`, `listDirectories`, `updateAgentConfig`, `createGenericAgent`, `saveProjectConfig`, `resumeExecution`) y soporta cabecera `X-VFlow-CSRF`. | `packages/contracts/openapi.yaml` |
| **FR-202** | Proyectos y Carpetas | En Desktop (Tauri) el botón *Seleccionar carpeta* abre diálogo nativo (`tauri-plugin-dialog`); en Web abre un explorador/autocompletado de directorios locales vía daemon. `CreateProject` valida repositorio Git y detecta stack. Permite borrar proyecto, ver/resolver `dirty_files` y editar/guardar `.vflow/config.yaml`. | `GET /api/v1/fs/directories`, `POST /api/v1/projects`, `DELETE /api/v1/projects/{id}`, `PUT /api/v1/projects/{id}/config` |
| **FR-203** | Agentes CLI | `Detect` y `HealthCheck` validan código de salida `0` de `--version`, buscan en rutas estándar de usuario fuera de login shell, preservan `config_json`, registran `generic-cli` y permiten configurar `binary_path` y referencias de secretos (`env://`/`libsecret`). | `PUT /api/v1/agents/{id}/config`, `POST /api/v1/agents/generic` |
| **FR-204** | Ejecución Asíncrona y Cancelación | `POST /api/v1/workflows/{id}/run` responde `202 Accepted` de inmediato y corre en contexto de daemon. Cerrar Desktop/Web/TUI no detiene runs activos. `CancelExec` y `CancelRun` cancelan goroutines y process groups reales y persisten el estado usando un contexto independiente. | `POST /api/v1/workflows/{id}/run`, `POST /api/v1/executions/{id}/cancel`, `POST /api/v1/runs/{id}/cancel` |
| **FR-205** | Checkpoints, Resume y `OnDecide` | Se elimina `auto_continue_test`. Las ejecuciones pausadas persisten checkpoint en SQLite (migración `00002_*`). Decidir una aprobación (`OnDecide`) reanuda el workflow, aprueba el plan, resuelve crash recovery (`retry`/`inspect_and_integrate`/`discard`), actualiza confianza de cuarentena o resuelve dirty tree. | `POST /api/v1/approvals/{id}/decide`, `POST /api/v1/executions/{id}/resume` |
| **FR-206** | Aislamiento y Scheduler | Cada `NodeAgent` en una wave paralela obtiene su propio `Workspace`/worktree y persiste `run.WorkspaceID` antes de ejecutar. `Scheduler.RunDAG` propaga fallos a tareas dependientes sin entrar en deadlock. | Core interno + `GET /api/v1/runs` |
| **FR-207** | Verificación Real | `VerificationEngine` carga checks desde `.vflow/config.yaml` y los ejecuta dentro de `WorktreeProcessSandbox` con env filtrado y salida redactada. Ningún `Task` o `Run` pasa a `succeeded` sin reporte de verificación aprobado (Constitución P4). | `POST /api/v1/runs/{id}/verify`, `GET /api/v1/runs/{id}/report` |
| **FR-208** | Política, Secretos y Redacción | `PolicyEngine`, `AuditService`, `TaskCapabilityResolver` y `SecretStore` se cablean en `daemon.go`. `SecretRedactor` cubre logs, eventos, `AuditLog`, `ArtifactStore`, `runs.agent_summary`/`error_msg` y logs de verificación. | `GET/PUT /api/v1/policies`, `GET /api/v1/audit` |
| **FR-209** | Hardening de Seguridad | `Integrate` exige `GateType == integration`, coincidencia de `RunID`/`ProjectID`, árbol principal limpio, respeta `TargetBranch` y registra auditoría. `CaptureDiff` usa `-uall`. `vflow web` exige loopback y protege `X-VFlow-CSRF`. `DiscoveryEngine` bloquea symlinks fuera del repo y hashea todo el directorio del skill. `WS` pagina replay sin perder eventos (>500). | `POST /api/v1/runs/{id}/integrate`, `GET /api/v1/events/ws` |
| **FR-210** | Design System y App Shell | Tokens 3 capas en `design-system/v-flow/`, fuentes offline `IBM Plex Sans` + `JetBrains Mono`, Tailwind v4 `@source`, primitivos Radix UI / `shadcn/ui`, Topbar `44px`, Sidebar colapsable (`220px` / `56px` `< 1120px`) y `CommandPalette` operativo (`Escape`, autofocus, `↑`/`↓`/`Enter`, acciones reales). | `design-system/v-flow/*`, `packages/ui/*` |
| **FR-211** | Feedback y Aprobaciones UI | Banner global de conexión/reintento del daemon, toasts + errores inline enfocables en toda mutación, skeletons estables, empty states con CTA y modal/drawer dedicado de Aprobaciones (riesgo, payload, `chosen_option`, nota auditable). WebSocket invalida queries para todos los prefijos de eventos. | `apps/web/src/*` |
| **FR-212** | Workflows Designer | Drag-and-drop real (y clic) desde paleta compacta de 10 nodos, selector de workflows guardados, `colorMode={theme}`, edición de condiciones en aristas, estado en vivo por nodo, IDs únicos sin colisiones y YAML bidireccional con indicador de cambios sin guardar. | `apps/web/src/views/WorkflowsView.tsx` |
| **FR-213** | Tasks & Execution Monitor | Acciones reales: Crear tarea, Plan with Agent, Verify, Integrate (`merge`/`cherry_pick`/`patch`/`pr_branch`), Cancel. Timeline estructurado filtrable, consola ANSI cronológica con colores SGR reales (y manejo seguro de CSI no-SGR), Diff Viewer con números de línea, árbol navegable, side-by-side alineado y syntax highlighting. | `apps/web/src/views/TasksMonitorView.tsx`, `packages/ui` |
| **FR-214** | Capability Hub & Settings | `CapabilityHub` incluye botón de scan, filtros, `scope`/`source_path`/`permissions`, bindings y matriz de compatibilidad. `Settings & Audit` incluye editor real de políticas/autonomía, referencias de secretos, columnas completas y filtros server-side (`project_id`, `run_id`, `actor`, `action`). | `apps/web/src/views/{CapabilityHubView,SettingsAuditView}.tsx` |
| **FR-215** | Paridad Crítica CLI & TUI | CLI añade grupo `vflow run` (7 subcomandos), `--option` en `approval` y `--var` en `workflow run`. TUI corrige bug de índice filtrado en `a`/`t`/`d`, conecta `client.StreamEvents` con reconexión y muestra errores HTTP del snapshot. | `cmd/vflow/cli/*`, `internal/tui/*` |
| **FR-216** | i18n, Persistencia y E2E | 100 % de textos UI vía i18n `es`/`en` (incl. `StatusBadge` y `html lang`), persistencia en `localStorage`, suite Go E2E honesta sin backdoors y suite `@playwright/test` (`bun run test:e2e`) con verificación visual. | `packages/ui/src/i18n.ts`, `test/e2e/*`, `test/e2e-ui/*` |

---

## 4. Requisitos No Funcionales, Seguridad y Estándar UI/UX

- **NFR-201 (100 % Offline):** Ninguna petición externa para fuentes, iconos o assets; todo empaquetado localmente.
- **NFR-202 (Contraste WCAG 2.2 AA):** Relación de contraste `≥ 4.5:1` en ambos temas (incluyendo botón ámbar en modo claro: `#FFFFFF` sobre `#B45309` = `5.02:1`).
- **NFR-203 (Teclado y Foco):** Cero `outline-none` sin reemplazo `focus-visible`; focus trap y `Escape` en modales/`CommandPalette`; `aria-label`/`<label>` en todos los inputs; `aria-current="page"`; `aria-live="polite"`; respeto a `prefers-reduced-motion`.
- **NFR-204 (Ventanas):** Cero overflow horizontal ni apilamientos rotos en `960×640` (minWidth Tauri) y `1360×860`.
- **NFR-205 (Cero errores en consola):** Cero `console.error`, cero `404` y cero warnings de WebSocket al cargar la aplicación.
- **NFR-206 (Migraciones inmutables):** `migrations/00001_initial_schema.sql` permanece intacta; cualquier nuevo esquema va en `migrations/00002_*.sql`.
- **NFR-207 (Calidad continua):** `go test -race ./...`, `golangci-lint run`, `bun run typecheck`, `bun run check`, `bun run test`, `cargo test`, `bun run test:e2e` y `./scripts/hooks/verify-task.sh --force` en verde.

---

## 5. Criterios de Aceptación (`AC-201` – `AC-216`)

| ID | Criterio Verificable | Evidencia Requerida |
| --- | --- | --- |
| **AC-201** | En navegador y Tauri Desktop, `GET /api/v1/agents` y `POST /api/v1/agents/detect` responden y renderizan sin `Illegal invocation`. | Playwright E2E + `packages/api-client` test con `globalThis.fetch` |
| **AC-202** | Un binario CLI roto (exit code ≠ 0 en `--version`) aparece como `available: false` / `unhealthy` con el error real visible en `Agents`. | Test unitario `cliagent` + verificación UI |
| **AC-203** | En Desktop Tauri el botón *Seleccionar carpeta* abre el diálogo nativo; en Web el explorador vía daemon lista y selecciona un repo Git válido. | Test API `/fs/directories` + Playwright E2E |
| **AC-204** | Al cerrar cliente Web/WS durante una ejecución activa en `vflow daemon`, la ejecución continúa hasta completarse sin cancelarse. | Go E2E real (sin mock síncrono) |
| **AC-205** | `POST /api/v1/executions/{id}/cancel` y `POST /api/v1/runs/{id}/cancel` detienen realmente el proceso/goroutine y persisten estado `cancelled`. | Go E2E + `vflow run cancel` |
| **AC-206** | Un workflow con nodo `approval` pausa con checkpoint en SQLite (sin backdoor) y se reanuda al aprobar vía `OnDecide`. | Go E2E + Playwright E2E |
| **AC-207** | Dos nodos `agent` en paralelo crean worktrees distintos y no comparten archivos ni sobrescriben `runs.workspace_id`. | Go integration test |
| **AC-208** | `VerificationEngine` ejecuta un check real fallido de `.vflow/config.yaml` e impide que `Task`/`Run` se marquen `succeeded`. | Go E2E + test de seguridad de sandbox |
| **AC-209** | `Scheduler.RunDAG` finaliza sin deadlock cuando falla una tarea padre con dependientes. | Go unit/race test |
| **AC-210** | `Integrate` rechaza aprobaciones de otro gate/run/proyecto o con árbol principal sucio; `vflow web` rechaza `--listen 0.0.0.0:*`; `DiscoveryEngine` rechaza symlinks fuera del repo; `SecretRedactor` cubre audit/artifacts/runs. | Suite `test/security/` |
| **AC-211** | `bun run test:e2e` ejecuta `@playwright/test` contra `vflow daemon` + `MockAdapter` con 0 errores de consola y capturas en oscuro/claro (`960×640` y `1360×860`). | Reporte Playwright + screenshots |
| **AC-212** | `CommandPalette` abre como modal centrado (no tercera columna), enfoca el input, navega con `↑`/`↓`/`Enter` y cierra con `Escape`. | Playwright E2E |
| **AC-213** | Todas las mutaciones y queries muestran loading/error/feedback claro; cambiar de proyecto en Topbar actualiza todas las vistas. | Playwright E2E |
| **AC-214** | `Workflows Designer` permite drag-and-drop, cargar workflows guardados, editar condiciones en aristas, ver `colorMode` correcto y estado en vivo por nodo. | Playwright E2E + captura visual |
| **AC-215** | `Tasks Monitor` permite crear tarea, verificar, integrar, cancelar, filtrar Timeline, leer ANSI cronológico con colores y revisar Diff side-by-side alineado con números de línea. | Playwright E2E + captura visual |
| **AC-216** | `vflow run` expone los 7 subcomandos; en TUI filtrar aprobaciones y pulsar `a` decide exactamente el ítem seleccionado, y el WS recibe eventos en vivo. | Go CLI + TUI tests |
