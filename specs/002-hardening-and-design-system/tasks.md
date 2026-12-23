# Tareas — Spec 002: Hardening y Sistema de Diseño (`specs/002-hardening-and-design-system/tasks.md`)

> Checklist atómico para [spec.md](spec.md) y [plan.md](plan.md).
> Ninguna tarea debe marcarse `[x]` sin evidencia de ejecución de tests y verificación real.

---

## Fase 1 — Desbloqueo Inmediato y Contratos
- [x] **T201** Corregir `VFlowClient` en `packages/api-client/src/index.ts` ligando `fetch` a `globalThis` + añadir test usando `globalThis.fetch` sin mock de constructor.
- [x] **T202** Añadir `@source "../../../packages/ui/src";` en `apps/web/src/index.css` y favicon SVG local en `apps/web/index.html` (cero `404 /favicon.ico`).
- [x] **T203** Actualizar `packages/contracts/openapi.yaml` con `GET /api/v1/fs/directories`, `PUT /api/v1/projects/{id}/config`, `PUT /api/v1/agents/{id}/config`, `POST /api/v1/agents/generic`, `POST /api/v1/executions/{id}/resume` y filtros `run_id`/`actor`/`action` en `GET /api/v1/audit`; ejecutar `make generate-contracts`.
- [x] **T204** Crear migración inmutable `migrations/00003_spec002_hardening.sql` (`00002_fts_triggers.sql` ya existía) con tabla de checkpoints de workflow y queries `sqlc` (`make generate-sqlc`), dejando `00001_initial_schema.sql` intacta.
- [x] **T205** Exponer comando Tauri `pick_project_folder` en `apps/desktop/src-tauri/src/lib.rs`, unificar soporte loopback `::1` en `tauri.conf.json`/`lib.rs`/`middleware.go`/`config.go`, y crear endpoint seguro `GET /api/v1/fs/directories`.
- [x] **T206** Corregir `cliagent.Detect`/`HealthCheck` (validar exit code `0`, error real visible, búsqueda ampliada en rutas de usuario fuera de login shell, preservar `config_json` en `AgentRegistry.DetectAll`).

## Fase 2 — Core Durable, Orquestador y Seguridad (P4/P5/P6)
- [x] **T207** Refactorizar `RunWorkflow` para ejecución asíncrona en contexto de daemon (`202 Accepted` inmediato) con registro de `cancelFunc` por `execution_id` y `run_id`.
- [x] **T208** Cablear `CancelExec`, `CancelRun`, `OnDecide` y `ValidateWF` en `cmd/vflow/cli/daemon.go`, garantizando cancelación de process groups y persistencia con contexto independiente.
- [x] **T209** Eliminar el backdoor `auto_continue_test` en `internal/orchestrator/node_handlers.go`; implementar persistencia y reanudación de checkpoints (`Resume`) al aprobar `GateWorkflowApproval`.
- [x] **T210** Aislar un worktree distinto por cada `NodeAgent` en waves paralelas y persistir `run.WorkspaceID` antes de iniciar el agente.
- [x] **T211** Corregir `VerificationEngine` para cargar checks de `.vflow/config.yaml`, ejecutarlos vía `WorktreeProcessSandbox` con `FilterEnv` + `Redactor`, y exigir verificación antes de `TaskSucceeded`/`RunSucceeded`.
- [x] **T212** Corregir deadlock de `Scheduler.RunDAG` cuando falla una tarea padre con dependientes + añadir test multi-tarea con `-race`.
- [x] **T213** Cablear `PolicyEngine`, `AuditService`, `TaskCapabilityResolver`, `ContextManager`, `SecretStore` (inyección segura `env://`/`libsecret` para API keys en `clibase`), `cliagent.NewGeneric` y guardias `CanTransition*` en `daemon.go`.
- [x] **T214** Endurecer seguridad: `WorkspaceManager.Integrate` (`GateType`/`RunID`/`ProjectID`/`TargetBranch`/árbol limpio/audit log), `CaptureDiff -uall`, `vflow web` loopback + `X-VFlow-CSRF`, `DiscoveryEngine` (EvalSymlinks + hash completo del skill), `TrustCapability` vinculado a aprobación, `WS` replay paginado + `OriginPatterns`, nil-body guards en `handlers_phase3.go`, y `SecretRedactor` en `AuditLog`/`ArtifactStore`/`runs`/logs de verificación.
- [x] **T215** Actualizar `VFlowClient` (`deleteProject`, `planTask`, `cancelRun`, `listCapabilityBindings`, `createCapabilityBinding`, `listDirectories`, `saveProjectConfig`, `updateAgentConfig`, `createGenericAgent`, `resumeExecution`, `X-VFlow-CSRF`).

## Fase 3 — Design System y `packages/ui` (`shadcn/ui` + Radix UI)
- [x] **T216** Registrar ADR para las nuevas dependencias (`@fontsource/*`, `@radix-ui/*`, `@playwright/test`) y añadir fuentes offline `IBM Plex Sans` + `JetBrains Mono` en `apps/web` / `packages/ui`.
- [x] **T217** Migrar `packages/ui/src/tokens.css` al sistema canónico de 3 capas de `design-system/v-flow/tokens.css` (con contraste WCAG 2.2 AA `≥ 4.5:1` en oscuro y claro).
- [x] **T218** Construir componentes accesibles en `packages/ui` sobre Radix UI / `shadcn/ui`: `ActionButton`, `Input`, `Textarea`, `Select`, `Tabs`, `Tooltip`, `Dialog`, `Drawer`, `Toast`/`Toaster`, `Skeleton`, `EmptyState`, `StatusBadge` y `Panel`.
- [x] **T219** Reparar `CommandPalette` (modal real, autofocus, focus trap, `↑`/`↓`/`Enter`, `Escape`, retorno de foco) y conectarlo con acciones operativas reales.
- [x] **T220** Implementar `AppShell` (`Topbar 44px` con selector global de proyecto + estado daemon/WS + contador de aprobaciones + `Ctrl+K`; `Sidebar` colapsable `220px`/`56px` `< 1120px`), banner global de conexión/reintento del daemon y `ApprovalDrawer` dedicado.
- [x] **T221** Completar diccionario `packages/ui/src/i18n.ts` (`en`/`es` 100 %, incl. `StatusBadge` y `<html lang>`) y persistir `theme`, `locale`, `selectedProjectId` y `sidebarCollapsed` en `localStorage`.

## Fase 4 — Paridad Completa de las 7 Vistas UI
- [x] **T222** Completar `OverviewView` (KPIs clicables, ejecuciones activas, salud de agentes, estados loading/error/empty y `ApprovalDrawer`).
- [x] **T223** Completar `ProjectsView` (botón nativo Tauri + explorador Web, validación Git, borrar proyecto, lista/resolución de `dirty_files`, editor y guardado de `.vflow/config.yaml`).
- [x] **T224** Completar `AgentsView` (estado real `healthy`/`available`, detalle de error visible, feedback de `Health check`, editor `binary_path`, registro `generic-cli`, refs `env://`/`libsecret`).
- [x] **T225** Completar `CapabilityHubView` (botón scan, filtros/búsqueda, `scope`/`source_path`/`permissions`, bindings, matriz de compatibilidad y acciones vía `ApprovalDrawer`).
- [x] **T226** Completar `SettingsAuditView` (editor de políticas/autonomía, vista de referencias de secretos, columnas completas de auditoría y filtros server-side).
- [x] **T227** Completar `WorkflowsView` (paleta compacta con drag-and-drop real, lista/carga de workflows guardados, `className={theme}` con estilos React Flow dark/light, edición de condiciones en aristas, badge de estado en vivo por nodo, IDs únicos sin colisiones y YAML sincronizado con indicador *dirty*).
- [x] **T228** Completar `TasksMonitorView`, `DiffViewer` y `AnsiLogConsole` (Crear tarea, Plan with Agent, Verify, Integrate, Cancel; Timeline filtrable; Consola ANSI cronológica con colores SGR reales; Diff con números de línea, árbol navegable, side-by-side alineado y syntax highlighting).
- [x] **T229** Ampliar invalidación WebSocket en `apps/web/src/App.tsx` a todos los prefijos (`run.*`, `task.*`, `execution.*`, `verification.*`, `workspace.*`, `approval.*`, `capability.*`) y detectar actor real (`desktop:local` vs `web:local`).

## Fase 5 — Paridad Crítica CLI y TUI
- [x] **T230** Implementar grupo `vflow run` (7 subcomandos: `list`, `get`, `cancel`, `diff`, `report`, `verify`, `integrate`), `--option` en `approval approve/reject` y `--var` en `workflow run`.
- [x] **T231** Corregir bug de índice filtrado en `internal/tui/` (`currentDetail` y acciones `a`/`x`/`t`/`d`), conectar `client.StreamEvents` con reconexión `?after_seq=`, mostrar errores HTTP del snapshot y soportar caracteres UTF-8 en filtro.
- [x] **T232** Añadir pruebas automatizadas para `vflow run` en `cmd/vflow/cli/` y pruebas de filtro+aprobación, WS stream y manejo de errores en `internal/tui/`.

## Fase 6 — Playwright E2E, Regresión Visual y Cierre Honesto
- [x] **T233** Reescribir `test/e2e/mvp_e2e_test.go` sin backdoors (`auto_continue_test`, SQLite directo ni WS cerrado antes del run) probando AC-204..AC-210 reales.
- [x] **T234** Instalar `@playwright/test`, crear `playwright.config.ts`, script `bun run test:e2e` y suite `test/e2e-ui/` cubriendo AC-201..AC-215 contra `vflow daemon` + `MockAdapter`.
- [x] **T235** Capturar y revisar screenshots en oscuro y claro para las 7 vistas, `CommandPalette` y `ApprovalDrawer` en `960×640` y `1360×860`, verificando 0 errores de consola y contraste WCAG 2.2 AA.
- [x] **T236** Ejecutar `go test -race ./...`, `golangci-lint run`, `bun run typecheck`, `bun run check`, `bun run test`, `cargo test`, `bun run test:e2e` y `./scripts/hooks/verify-task.sh --force` → **`VERIFICATION APPROVED`**.
