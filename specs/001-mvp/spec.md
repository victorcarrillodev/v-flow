# Spec 001 — V-Flow MVP Multimodal (`specs/001-mvp/spec.md`)

- **Estado:** Cerrada como Baseline v0.1 (remediación y estándar UI/UX continuados en [Spec 002](../002-hardening-and-design-system/spec.md))
- **Versión:** 1.0
- **Fecha:** 2026-12-23
- **Documentos rectores:** [constitution.md](../../constitution.md) · [architecture.md](../../architecture.md) · [ADRs](../../docs/decisions/README.md)

---

## 1. Objetivo y Escenario Maestro del MVP

Entregar la primera versión operativa completa de **V-Flow** (`v-flow`), plataforma local-first y agnóstica para orquestar agentes de desarrollo en Linux, demostrando el ciclo completo auditable desde **Desktop (Tauri 2, interfaz principal)**, **Web local**, **TUI operativa (Bubble Tea)** y **CLI (Cobra)**:

> **Escenario E2E de cierre del MVP:**
> Registrar un repositorio Git local → detectar agentes instalados y descubrir capacidades (`skills`, `project skills`, `hooks`, `MCP`, `rules`, `tools`, `extensions`) con cuarentena → aprobar una capacidad descubierta → crear tareas con dependencias o paralelas (manualmente, vía *Plan with Agent* o desde el Workflow Designer de 10 nodos) → ejecutar en Git worktrees aislados con concurrencia configurable → seguir eventos/logs en vivo en Desktop/Web y TUI → ejecutar verificaciones reproducibles → inspeccionar el diff enriquecido y el `VerificationReport` → aprobar e integrar de forma controlada (`merge`/`cherry-pick`/patch/rama PR) dejando traza completa en el Audit Log.

---

## 2. Alcance

### 2.1 Incluido en el MVP (In-Scope)

1. **Core Go y Binario Único (`vflow`):**
   - Subcomandos `vflow daemon`, `vflow tui`, `vflow web`, `vflow project`, `vflow agents`, `vflow capabilities`, `vflow task`, `vflow workflow`, `vflow execution`, `vflow approval`, `vflow audit`.
   - Daemon independiente persistente en `127.0.0.1` (HTTP REST `/api/v1/*` + WebSocket `/api/v1/events/ws` con bearer token local, validación `Origin`/CSRF, `seq` monotónico y reconexión `?after_seq=`).
   - Persistencia SQLite pure-Go (`modernc.org/sqlite`) con `WAL + FTS5`, `sqlc`, migraciones inmutables Goose y artefactos pesados en `~/.local/share/vflow/artifacts/` con hash SHA-256.
   - Contratos Contract-First en `packages/contracts/` (OpenAPI 3.1 + JSON Schema) generando código Go (`oapi-codegen`) y TypeScript (`openapi-typescript`).
2. **Modelo Unificado y Orquestación:**
   - Dominio unificado `Workflow → Execution → Task → Run`.
   - DAG Validator sin ciclos + Scheduler con concurrencia real configurable (`max_concurrency=2` por defecto, configurable a `1` o `N`).
   - Motor de Workflows en Go con los **10 tipos de nodos** (`Trigger`, `Agent`, `Task`, `Condition`, `Parallel / Merge`, `Capability Resolver`, `Approval / Human Input`, `Verification`, `Git Operation`, `End`) sobre esquema versionado YAML/JSON independiente de React Flow.
   - **Planner en modo dual:** creación manual/plantilla + *"Plan with Agent"* (borrador estructurado revisable antes de pasar a `ready`).
   - Recuperación segura tras crash: `running`/`verifying` → `interrupted` + `needs_approval` conservando worktree y diff parcial.
3. **Agent Registry y Adaptadores:**
   - Base común CLI (`adapters/agents/clibase`) con streaming, timeouts, cancelación de process groups, env filtrado y métricas *best-effort* de tokens/coste.
   - Adaptadores: `opencode`, `claude`, `codex`, `gemini`, `generic-cli` y **`mock` (`MockAdapter` determinista obligatorio)**.
   - Fallback con bloqueo y propuesta de candidato compatible bajo aprobación explícita.
4. **Capability Hub Completo (7 categorías, 5 ecosistemas):**
   - Descubrimiento, normalización, hash SHA-256, scopes (Global, Agent, Project, Task, Session), matriz de compatibilidad, resolución por precedencia de 5 capas y cuarentena obligatoria.
   - Categorías: `Skill`, `Project Skill`, `Hook` (nativos del Core con límite anti-recursión + lectura de hooks externos sin apropiarse), `MCP Server` (discovery, inspección, conexión bajo demanda, allowlist de tools, timeouts), `Rule / Instruction`, `Tool`, `Extension` (contrato interno versionado).
   - Ecosistemas escaneados: estándares abiertos/`.vflow/` (`AGENTS.md`, `.agents/skills/`, `.mcp.json`), Claude Code, OpenCode, Codex CLI y Gemini/Antigravity.
5. **Context Manager, Workspaces y Verificación:**
   - `Context Manager` con puertos (`MemoryProvider`, `CodeIntelligenceProvider`) e implementación `LocalIndexProvider` (árbol, stack, archivos clave, git status/diff, FTS5).
   - `Workspace Manager` sobre Git worktrees: Dirty Working Tree Guard (pausa y pide decisión explícita), ramas aisladas por `Run`, captura de diffs y **integración controlada tras aprobación** (`merge`, `cherry-pick`, aplicar patch o dejar rama lista).
   - `Verification Engine` híbrido: autodetección de stack que propone borrador en `.vflow/config.yaml` + ejecución determinista de checks (`static`, `build`, `unit`, `integration`, `security`, `acceptance`, `diff_review`) + `VerificationReport`.
6. **Seguridad, Políticas y Secretos:**
   - Modo `supervised` por defecto (soporte en dominio para `manual`, `supervised`, `auto_limited`).
   - Gates de aprobación obligatorios (integración a repo base, activar capability en cuarentena, tools MCP de escritura/red/datos sensibles, fallback de proveedor, resolución de árbol Git sucio).
   - `SecretStore`: `env://VAR` + `libsecret` en Linux (con fallback seguro) + redactor automático en logs/eventos.
   - Puerto `ExecutionSandbox` implementado con `WorktreeProcessSandbox`.
   - Core y UIs **100 % offline** y con cero telemetría.
7. **Interfaces Visuales y Terminal:**
   - **Desktop Tauri 2 (interfaz principal)** + **Web UI local (`vflow web`)** compartiendo 100 % del frontend React/TS/Vite/Tailwind/shadcn/Zustand/TanStack Query con estética **"Engineering Mission Control"** (oscuro por defecto + toggle modo claro), `Ctrl+K` Command Palette e **i18n (`en` / `es`)**.
   - **7 secciones completas:** `Overview`, `Projects & Workspaces`, `Tasks & Execution Monitor` (Timeline estructurado filtrable + consola ANSI cruda + Visor de Diffs unified/side-by-side con syntax highlighting + `VerificationReport`), `Workflows` (**Workflow Designer completo tipo n8n con React Flow/XYFlow y los 10 nodos**), `Agents`, `Capability Hub` y `Settings & Audit Log`.
   - **TUI operativa (`vflow tui`)** en Bubble Tea + Lipgloss estilo `lazygit`/`k9s` (paneles navegables con `hjkl`, crear/lanzar tareas y workflows, logs streaming, diffs resumidos, aprobar/rechazar gates y cancelar runs).

### 2.2 Fuera de Alcance en el MVP (Post-MVP)

- Extensión de VS Code (`apps/vscode/`).
- Adaptadores reales para **Engram** y **CodeGraph** (solo los puertos y `LocalIndexProvider` entran en MVP).
- Sandboxes activos de SO/contenedor (`bwrap` y Docker — solo el puerto `ExecutionSandbox` entra en MVP).
- Soporte para proyectos sin Git (copias de trabajo locales).
- Marketplace público de extensiones/skills.
- Empaquetadores e instaladores nativos de macOS y Windows (Linux-first en MVP; arquitectura portable).
- Ejecución distribuida / motores externos como Temporal.

---

## 3. Requisitos Funcionales

| ID | Área | Requisito |
| --- | --- | --- |
| **FR-01** | Proyectos | Registrar, listar, inspeccionar y eliminar proyectos Git locales; autodetectar stack y generar borrador editable `.vflow/config.yaml`. |
| **FR-02** | Agentes | Detectar agentes CLI instalados sin ejecutar tareas de escritura; reportar versión, transporte, capacidades reales y salud (`HealthCheck`); soportar los 5 adaptadores CLI reales + `MockAdapter`. |
| **FR-03** | Capability Hub | Escanear los 5 ecosistemas para las 7 categorías, calcular SHA-256, poner recursos nuevos o modificados en `quarantined`, mostrar origen/scope/permisos/compatibilidad y exigir aprobación para confiar y vincular. |
| **FR-04** | Resolver & Policy | Resolver el conjunto mínimo autorizado de capacidades para cada tarea aplicando precedencia de 5 capas sin permitir que una preferencia anule una denegación de seguridad. |
| **FR-05** | Planner | Permitir crear tareas/DAG manualmente y mediante *"Plan with Agent"*, produciendo un borrador validado contra JSON Schema que el usuario revisa antes de pasar a `ready`. |
| **FR-06** | Workflows | Crear, editar, validar contra el Core, guardar en `.vflow/workflows/*.yaml` y ejecutar workflows con los 10 tipos de nodos desde Desktop, Web, CLI o TUI sin conversión manual. |
| **FR-07** | Scheduler | Ejecutar tareas respetando dependencias DAG, `max_concurrency` configurable (default 2), timeouts, reintentos y bloqueo con sugerencia de fallback bajo aprobación ante fallo de entorno. |
| **FR-08** | Workspaces | Verificar estado del repo; pausar y pedir decisión ante árbol sucio; aislar cada `Run` en su propio Git worktree/branch; capturar diff estructurado e integrar de forma controlada tras aprobación (`merge`, `cherry-pick`, patch o rama PR). |
| **FR-09** | Verificación | Ejecutar checks reproducibles declarados en `.vflow/config.yaml` sobre el worktree del `Run` y emitir `VerificationReport` separado del resumen del agente. |
| **FR-10** | Aprobaciones | Pausar ejecuciones de forma durable en cualquier gate obligatorio (`needs_approval`), emitir evento en tiempo real y permitir aprobar/rechazar desde Desktop, Web, TUI o CLI registrando actor y motivo en `audit_logs`. |
| **FR-11** | Recuperación | Al reiniciar `vflow daemon`, detectar runs huérfanos en `running`/`verifying`, marcarlos `interrupted` + `needs_approval` y preservar worktrees y diffs para decisión del usuario. |
| **FR-12** | Desktop & Web | Proveer la UI "Engineering Mission Control" (oscuro/claro, i18n `en`/`es`, `Ctrl+K`) con las 7 vistas, Workflow Designer de 10 nodos, Timeline estructurado + consola ANSI y Visor de Diffs unified/side-by-side. |
| **FR-13** | TUI & CLI | Proveer `vflow tui` estilo `lazygit`/`k9s` con control operativo completo del MVP y `vflow` CLI automatizable para scripting y CI local. |
| **FR-14** | Auditoría | Registrar toda acción relevante, decisión de política, invocación de herramienta y aprobación en `audit_logs`, consultable y filtrable por proyecto, run, actor y tipo. |

---

## 4. Requisitos No Funcionales y de Seguridad

- **NFR-01 (Offline y Privacidad):** Cero llamadas de red del Core; 100 % operable offline con `MockAdapter` o agentes locales.
- **NFR-02 (Seguridad Local API):** Binding exclusivo `127.0.0.1`, token aleatorio `0600`, validación de `Origin` y protección CSRF.
- **NFR-03 (Cero Secretos en Plano):** Secretos exclusivamente vía `env://` o `libsecret`; redacción automática en logs, eventos y artefactos.
- **NFR-04 (Defensa contra Prompt Injection):** Ningún contenido de archivos, skills, respuestas MCP o salidas de agentes puede mutar políticas ni saltarse gates de aprobación.
- **NFR-05 (Latencia de Eventos):** Streaming WebSocket con entrega ordenada (`seq`), reconexión automática (`?after_seq=`) y latencia local < 150 ms por evento.
- **NFR-06 (Calidad):** `go test -race ./...`, `golangci-lint`, `bun run typecheck`, `bun run check` (Biome) y tests de contrato/seguridad en verde en CI local.
- **NFR-07 (Modularidad):** Fronteras hexagonales limpias y archivos cohesivos (< 400–500 líneas salvo código generado).

---

## 5. Criterios de Aceptación del MVP

| ID | Criterio Verificable |
| --- | --- |
| **AC-01** | El usuario registra y abre un proyecto Git local desde CLI, TUI o Desktop/Web y obtiene detección de stack con borrador `.vflow/config.yaml`. |
| **AC-02** | El sistema detecta agentes instalados mediante adaptadores (`MockAdapter` siempre disponible + al menos un agente real como `claude` cuando está instalado) sin ejecutar escritura durante el escaneo. |
| **AC-03** | Una tarea (o DAG de tareas dependientes y paralelas) puede planificarse, asignarse, ejecutarse con `max_concurrency` y cancelarse limpiamente. |
| **AC-04** | Cada `Run` queda vinculado en SQLite a un `Project`, `Task`, `Agent` y `Workspace` (Git worktree y rama aislada). |
| **AC-05** | Los eventos estructurados y logs crudos en tiempo real son consultables tanto en Desktop/Web (Timeline + ANSI) como en `vflow tui` con reconexión sin pérdida. |
| **AC-06** | El diff completo (unified y side-by-side en Desktop/Web; resumido en TUI) se presenta antes de integrar cambios, y jamás se toca un árbol principal sucio sin decisión explícita del usuario. |
| **AC-07** | El `Verification Engine` ejecuta al menos una verificación configurable sobre el worktree y genera un `VerificationReport` auditable independiente del resumen del agente. |
| **AC-08** | Toda operación sensible definida en política (integración a rama base, activar capability en cuarentena, MCP con escritura/red, fallback de proveedor, dirty tree) exige aprobación humana explícita y queda en `audit_logs`. |
| **AC-09** | El Discovery Engine cataloga capacidades en los 5 ecosistemas con SHA-256, pone las nuevas/modificadas en `quarantined` y bloquea su uso hasta aprobación. |
| **AC-10** | Un workflow con los 10 tipos de nodos creado en el Workflow Designer (Desktop/Web) se valida contra el Core, se guarda en YAML y se ejecuta idénticamente desde CLI y TUI sin conversión manual. |
| **AC-11** | Cerrar la app Desktop, el navegador o la TUI no cancela ninguna ejecución activa en `vflow daemon`. |
| **AC-12** | Matar y reiniciar `vflow daemon` durante un `Run` activo marca ese `Run` como `interrupted` + `needs_approval` y preserva intacto el worktree y el diff parcial sin duplicar acciones. |
| **AC-13** | Ningún secreto configurado en `env://` o `libsecret` aparece en texto plano en SQLite, YAML, artefactos ni payloads de eventos. |
| **AC-14** | Toda la suite E2E del MVP (Core + CLI + TUI + Desktop/Web contra `MockAdapter`) pasa 100 % offline. |

---

## 6. Cierre de Baseline v0.1 y Brechas Transferidas a Spec 002

Tras la auditoría exhaustiva ejecutada el **2026-12-23** (pruebas en vivo con Playwright MCP, revisión visual en modo oscuro/claro y en `960×640` / `1360×860`, ejecución de suites Go y análisis estático completo de Backend, Adaptadores, CLI, TUI y Frontend), esta especificación se cierra formalmente como **Baseline v0.1**. Las brechas verificadas que impiden el cumplimiento real de AC-01 a AC-14 se transfieren íntegramente a **[Spec 002 — Hardening y Sistema de Diseño](../002-hardening-and-design-system/spec.md)**:

1. **Bloqueantes Frontend y Desktop (Tauri 2):**
   - `VFlowClient` almacenaba `fetch` sin `.bind(globalThis)`, lanzando `TypeError: Illegal invocation` en 100 % de las peticiones de navegador y WebKitGTK.
   - `apps/web/src/index.css` carecía de `@source "../../../packages/ui/src";` en Tailwind v4, descartando clases críticas (`.fixed`, `.inset-0`, `.z-50`, `.p-4`, `.disabled:opacity-50`, `.pt-24`).
   - `ProjectsView` no conectaba el diálogo nativo de carpetas (`tauri-plugin-dialog`) ni ofrecía explorador local en Web.
   - Las 16 llamadas `useQuery` y 8 de 9 `useMutation` ignoraban errores y estados de carga, ocultando fallos silenciosamente.
   - `CommandPalette` bloqueaba `Escape`, carecía de autofocus/navegación por teclado; React Flow no sincronizaba `colorMode`; la vista `Workflows` se rompía en `960×640`; i18n solo cubría ~25 % del texto; existían incumplimientos WCAG 2.2 AA (`outline-none`, contraste ámbar claro `3.92:1`).
   - Faltaban flujos interactivos en las 7 vistas y no existía ninguna suite `@playwright/test` pese a lo marcado en T6.3.
2. **Arquitectura de "islas", Orquestador y Seguridad Backend (Constitución P3/P4/P5/P6):**
   - Subsistemas construidos y probados en aislamiento (`Scheduler`, `PolicyEngine`, `AuditService`, `TaskCapabilityResolver`, `CompatibilityEngine`, `ContextManager`, `SecretStore`, `WorktreeProcessSandbox`, `hooks.Runner`, `mcp.Client`, `cliagent.NewGeneric`, `CanTransition*`) no estaban conectados en `cmd/vflow/cli/daemon.go`.
   - `RunWorkflow` se ejecutaba de forma síncrona sobre el `rctx` HTTP (violando P6 y AC-11); `CancelRun`, `CancelExec`, `OnDecide` y `ValidateWF` eran `nil`.
   - `VerificationEngine` corría `git status --short` (`checks = nil`) y `execAgentNode` marcaba `succeeded` antes de verificar (violando P4 y AC-07).
   - `NodeApproval` contenía el backdoor `auto_continue_test: "true"`; `WorkflowEngine` carecía de checkpoint/resume y compartía un único `lastWS` en waves paralelas; `Scheduler.RunDAG` entraba en deadlock si fallaba una tarea padre.
   - `cliagent.Detect` ignoraba códigos de salida distintos de 0 en `--version`, solo revisaba `PATH` básico, borraba `config_json` y `clibase.FilterEnv` eliminaba todas las API keys.
   - Brechas de seguridad: `WorkspaceManager.Integrate` no validaba `GateType`/`RunID`/`ProjectID` ni `TargetBranch` ni árbol sucio; `vflow web` no validaba loopback ni `X-VFlow-CSRF`; `DiscoveryEngine` seguía symlinks y no hasheaba scripts secundarios del skill; `SecretRedactor` no cubría `AuditLog`, `ArtifactStore`, `runs` ni logs de verificación; `WS` perdía eventos si había > 500 entre reconexiones; nil-pointer panics en `CreateCapabilityBinding` y `UpsertPolicy`.
3. **Paridad CLI/TUI y E2E honesto:**
   - CLI carecía por completo del grupo `vflow run` (0/7 endpoints), `--option` en `approval` y `--var` en `workflow run`.
   - TUI nunca conectaba el WebSocket en vivo, tragaba los 6 errores del snapshot HTTP y contenía un bug de seguridad donde `a`/`t` tras filtrar aprobaban/confiaban sobre el índice sin filtrar.
   - `test/e2e/mvp_e2e_test.go` daba falsos verdes por los backdoors y por no probar AC-03, AC-05, AC-06, AC-07, AC-11 y AC-12 de forma realista.
