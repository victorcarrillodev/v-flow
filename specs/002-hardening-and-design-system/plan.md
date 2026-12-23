# Plan Técnico — V-Flow Spec 002 (`specs/002-hardening-and-design-system/plan.md`)

- **Spec de referencia:** [spec.md](spec.md)
- **Sistema de diseño:** [MASTER.md](../../design-system/v-flow/MASTER.md) · [tokens.json](../../design-system/v-flow/tokens.json) · [tokens.css](../../design-system/v-flow/tokens.css)
- **Constitución:** [constitution.md](../../constitution.md)

---

## 1. Estrategia de Ejecución por Cortes Verticales

Para desbloquear cuanto antes el uso diario en Desktop Tauri 2 sin dejar deuda arquitectónica, Spec 002 se ejecuta en **6 fases ordenadas**:

```mermaid
flowchart LR
    F1["Fase 1\nDesbloqueo Inmediato\ny Contratos"] --> F2["Fase 2\nCore Durable, Agentes\ny Seguridad P4/P5/P6"]
    F1 --> F3["Fase 3\nDesign System\nRadix/shadcn + App Shell"]
    F2 --> F4["Fase 4\nParidad Completa\n7 Vistas UI"]
    F3 --> F4
    F2 --> F5["Fase 5\nParidad Crítica\nCLI y TUI"]
    F4 --> F6["Fase 6\nPlaywright E2E, Visual\ny Cierre Honesto"]
    F5 --> F6
```

---

## 2. Decisiones Técnicas y ADRs a Actualizar (Constitución E5)

Antes o durante la fase correspondiente se registrarán ADRs breves si se añaden dependencias estructurales:
- **Nueva migración Goose inmutable (`migrations/00002_spec002_hardening.sql`):**
  - Columnas/tabla de checkpoint para ejecuciones pausadas (`workflow_checkpoints` o `executions.checkpoint_json`).
  - No modificar ni borrar `migrations/00001_initial_schema.sql` bajo ninguna circunstancia.
- **Dependencias frontend nuevas (justificadas por Q8, Q9 y Q6):**
  - `@fontsource/ibm-plex-sans` y `@fontsource/jetbrains-mono` (fuentes 100 % offline, Constitución P1).
  - Primitivos de `@radix-ui/react-*` necesarios para `shadcn/ui` en `packages/ui` (`dialog`, `popover`, `tabs`, `select`, `tooltip`, `toast`, `dropdown-menu`, `slot`) + `class-variance-authority` / `clsx` / `tailwind-merge`.
  - `@playwright/test` como `devDependency` para `bun run test:e2e`.
- **Contratos Contract-First:** actualizar primero `packages/contracts/openapi.yaml` y regenerar con `make generate-contracts` antes de implementar nuevos handlers o métodos en `VFlowClient`.

---

## 3. Desglose por Fases

### Fase 1 — Desbloqueo Inmediato y Contratos
- Corregir `VFlowClient` (`fetch` ligado a `globalThis`) y añadir test real con `globalThis.fetch`.
- Añadir `@source "../../../packages/ui/src";` en `apps/web/src/index.css` y agregar favicon SVG local para eliminar `404 /favicon.ico`.
- Actualizar `packages/contracts/openapi.yaml` con:
  - `GET /api/v1/fs/directories` (explorador local acotado a rutas permitidas, para Web).
  - `PUT /api/v1/projects/{id}/config` (guardar `.vflow/config.yaml` validado).
  - `PUT /api/v1/agents/{id}/config` y `POST /api/v1/agents/generic` (`binary_path` editable + `generic-cli`).
  - `POST /api/v1/executions/{id}/resume` (reanudar desde checkpoint).
  - `GET /api/v1/audit` con filtros `run_id`, `actor`, `action`.
- Crear migración `migrations/00002_spec002_hardening.sql` + queries `sqlc` (`make generate-sqlc`).
- Exponer comando Tauri `pick_project_folder` (usando `tauri-plugin-dialog` ya instalado) y validar CSP/origin `::1` de forma consistente entre `tauri.conf.json`, `lib.rs`, `middleware.go` y `config.go`.
- Arreglar `cliagent.Detect`/`HealthCheck` (exit code `0` obligatorio, error real visible, búsqueda en rutas estándar de usuario, preservar `config_json`).
- **Criterio de salida:** en la app de escritorio ya funcionan `Detect Agents`, `Projects` (carpeta nativa + Web), `CommandPalette` modal y `0` errores de consola.

### Fase 2 — Core Durable, Orquestador y Seguridad (P4/P5/P6)
- `RunWorkflow` asíncrono en contexto de daemon (`context.Background()` derivado + registro de `cancelFunc` por `execution_id` y `run_id`).
- Cablear `CancelExec`, `CancelRun`, `OnDecide` y `ValidateWF` en `daemon.go`.
- Eliminar `auto_continue_test` de `node_handlers.go`; persistir y reanudar checkpoints en `WorkflowEngine`.
- Aislar un `Workspace`/worktree distinto por `NodeAgent` en waves paralelas y persistir `run.WorkspaceID` antes de ejecutar.
- Cablear `VerificationEngine` para leer checks desde `.vflow/config.yaml`, ejecutar dentro de `WorktreeProcessSandbox` con `FilterEnv` + `Redactor` y exigir verificación antes de `TaskSucceeded`/`RunSucceeded`.
- Corregir deadlock de `Scheduler.RunDAG` (propagar fallo a dependientes con test multi-tarea).
- Cablear `PolicyEngine`, `AuditService`, `TaskCapabilityResolver`, `ContextManager`, `SecretStore` (inyección segura `env://`/`libsecret` para API keys de agentes CLI reales), `cliagent.NewGeneric` y `CanTransition*`.
- Hardening: `Integrate` (`GateType`, `RunID`, `ProjectID`, `TargetBranch`, dirty check, audit log), `CaptureDiff -uall`, `vflow web` loopback + `X-VFlow-CSRF`, `DiscoveryEngine` (EvalSymlinks + hash completo del skill), `TrustCapability` enlazado a aprobación, `WS` replay paginado + `OriginPatterns`, nil-body guards en `handlers_phase3.go`.
- **Criterio de salida:** `go test -race ./...` y suite `test/security/` en verde cubriendo cada brecha.

### Fase 3 — Design System y `packages/ui` (`shadcn/ui` + Radix UI)
- Instalar `@fontsource/ibm-plex-sans`, `@fontsource/jetbrains-mono` y primitivos Radix UI en `packages/ui`.
- Reemplazar `packages/ui/src/tokens.css` con el sistema canónico de 3 capas de `design-system/v-flow/tokens.css`.
- Construir componentes accesibles en `packages/ui`: `ActionButton`, `Input`, `Textarea`, `Select`, `Tabs`, `Tooltip`, `Dialog`, `Drawer`, `Toast`/`Toaster`, `Skeleton`, `EmptyState`, `StatusBadge` (localizado + pulso `running` con `prefers-reduced-motion`), `Panel`, `CommandPalette` (autofocus, focus trap, `↑`/`↓`/`Enter`, `Escape`).
- Crear `AppShell` (`Topbar 44px` + `Sidebar` colapsable `220px`/`56px` `< 1120px`), banner global de conexión/reintento del daemon y `ApprovalDrawer` dedicado.
- Completar diccionario `packages/ui/src/i18n.ts` (`en`/`es` 100 %) + persistencia `localStorage` (`theme`, `locale`, `selectedProjectId`, `sidebarCollapsed`) + `<html lang>`.
- **Criterio de salida:** `bun run typecheck`, `bun run check`, `bun run test` y `bun run web:build` en verde.

### Fase 4 — Paridad Completa de las 7 Vistas
- **`Overview`:** KPIs clicables, ejecuciones activas, salud de agentes, banner/drawer de aprobaciones y actividad en vivo.
- **`Projects & Workspaces`:** selector de carpeta (nativo Tauri / explorador Web), validación Git, borrar proyecto, lista y resolución de `dirty_files`, editor + guardado de `.vflow/config.yaml`.
- **`Agents`:** estado real (`available` + `healthy` + `health_detail` + `binary_path`), feedback de `Health check`, editor de `binary_path` y formulario `generic-cli`, refs de secretos `env://`/`libsecret`.
- **`Capability Hub`:** botón scan, búsqueda/filtro, columnas `scope`/`source_path`/`permissions`, bindings, matriz de compatibilidad y aprobar/bloquear con `ApprovalDrawer`.
- **`Settings & Audit`:** editor real de políticas/autonomía, referencias de secretos, columnas completas de auditoría y filtros server-side.
- **`Workflows Designer`:** paleta compacta drag-and-drop (10 nodos), lista/carga de workflows guardados, `colorMode={theme}`, edición de condiciones en aristas, badge de estado en vivo por nodo, IDs únicos y YAML sincronizado con indicador *dirty*.
- **`Tasks & Execution Monitor`:** botones Crear tarea, Plan with Agent, Verify, Integrate (selector de modo + gate), Cancel; Timeline estructurado filtrable; Consola ANSI cronológica con colores SGR reales y manejo seguro de CSI no-SGR; Diff Viewer con números de línea, árbol navegable, side-by-side alineado y syntax highlighting.
- Ampliar invalidación WebSocket en `App.tsx` a todos los prefijos (`run.*`, `task.*`, `execution.*`, `verification.*`, `workspace.*`, `approval.*`, `capability.*`).
- **Criterio de salida:** todas las vistas sin fallos silenciosos, 100 % i18n `es`/`en` y funcionales en `960×640` y `1360×860`.

### Fase 5 — Paridad Crítica CLI y TUI
- **CLI (`cmd/vflow/cli/`):** añadir grupo `vflow run` (`list`, `get`, `cancel`, `diff`, `report`, `verify`, `integrate`), `--option` en `approval approve/reject`, `--var` en `workflow run`, y validación clara de `--file` / `auth.token`.
- **TUI (`internal/tui/`):** resolver índice filtrado en `currentDetail()` y en todas las acciones (`a`/`x`/`t`/`d`), conectar `client.StreamEvents` con bucle de reconexión `?after_seq=`, mostrar errores HTTP del snapshot en barra de estado y corregir soporte UTF-8 en filtro.
- **Criterio de salida:** tests de CLI (`vflow run`) y TUI (filtro+aprobación, WS stream, error visibility) pasando con `-race`.

### Fase 6 — Playwright E2E, Regresión Visual y Cierre Honesto
- Reescribir `test/e2e/mvp_e2e_test.go` sin backdoors (`auto_continue_test`, SQLite directo desde el test, WS cerrado antes del run).
- Instalar `@playwright/test`, configurar `playwright.config.ts` y crear `test/e2e-ui/` cubriendo AC-201..AC-216 contra `vflow daemon` + `MockAdapter`, verificando:
  - 0 `console.error`, 0 `404`, 0 warnings de WebSocket.
  - Capturas visuales en **oscuro y claro** para las 7 vistas, `CommandPalette` y `ApprovalDrawer` en `960×640` y `1360×860`.
  - Flujo de teclado (`Ctrl+K`, `Tab`, `↑`/`↓`/`Enter`, `Escape`).
- Ejecutar `./scripts/hooks/verify-task.sh --force` → **`VERIFICATION APPROVED`**.
