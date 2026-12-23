# Arquitectura de V-Flow (`architecture.md`)

> Documento maestro de arquitectura de **V-Flow** (`v-flow`).
> Consolida la especificación técnica v1.0, el anexo multimodal v1.1 y todas las decisiones arquitectónicas definidas para el MVP y su evolución. Subordinado a [constitution.md](constitution.md).

---

## 1. Visión Arquitectónica: Un Solo Core, Múltiples Interfaces

**V-Flow** sigue una arquitectura de **monolito modular hexagonal (puertos y adaptadores)** en Go, operando como un daemon local persistente (`vflow daemon`) empaquetado en un **único binario Go** (`vflow`) junto con la CLI (Cobra) y la TUI (Bubble Tea).

Ninguna interfaz contiene lógica crítica de orquestación, permisos, DAG, scheduler ni acceso directo a SQLite. Todas las interfaces consumen la misma API local versionada (REST + WebSocket) generada desde contratos compartidos.

```mermaid
flowchart TB
    subgraph UI["Interfaces Multimodales (Clientes Puros)"]
        Desktop["Desktop Principal\nTauri 2 + React/TS"]
        Web["Web Local\nReact + Vite (UI compartida)"]
        TUI["TUI Operativa\nvflow tui (Bubble Tea)"]
        CLI["CLI Automatizable\nvflow ... (Cobra)"]
        IDE["Extensión IDE (Post-MVP)\nVS Code (TypeScript)"]
    end

    subgraph Transport["Capa de Comunicación Local (127.0.0.1)"]
        API["HTTP REST /api/v1/*\nOpenAPI 3.1 + Bearer Token + Origin/CSRF"]
        WS["WebSocket /api/v1/events/ws\nEventos tipados secuenciales + reconexión"]
    end

    subgraph Core["V-Flow Core — Go (vflow daemon)"]
        App["Application Layer\nCasos de uso, autorización, comandos/consultas"]
        Domain["Domain Layer (Puro)\nWorkflow, Execution, Task, Run, Agent, Capability, Policy, Event"]
        Orch["Orchestration Engine\nPlanner · DAG Validator · Scheduler · Execution Controller"]
        CapHub["Capability Hub\nDiscovery · Compatibility · Resolver · Trust/Quarantine"]
        Ctx["Context Manager\nLocal Index + Ports (MemoryProvider, CodeIntelligenceProvider)"]
        Work["Workspace Manager\nGit Worktrees · Dirty Tree Guard · Diff & Integration"]
        Verif["Verification Engine\nStatic · Build · Unit · Integration · Security · Acceptance · Diff"]
        Pol["Policy & Audit Engine\nScopes (5 niveles) · Approval Gates · Budgets · Audit Trail"]
        Bus["Event Bus\nPublicación ordenada + Journal persistente"]
    end

    subgraph Infra["Infraestructura Local y Adaptadores"]
        DB["SQLite (modernc.org/sqlite)\nWAL + FTS5 + sqlc + Goose\n(Core = único escritor)"]
        FS["Filesystem (XDG)\nArtefactos, logs extensos, diffs, manifests"]
        Keychain["Secret Store\nenv:// + libsecret (Linux)"]
        Agents["Agent Adapters (CLI Base)\nOpenCode · Claude · Codex · Gemini · Generic CLI · Mock"]
        Caps["Capability Adapters\nSkills · Hooks · MCP Servers · Rules · Tools · Extensions"]
        Sandbox["ExecutionSandbox Port\nWorktree + Env Filter (bwrap / Docker post-MVP)"]
    end

    Desktop --> API & WS
    Web --> API & WS
    TUI --> API & WS
    CLI --> API & WS
    IDE -.-> API & WS

    API & WS --> App
    App --> Domain
    App --> Orch & CapHub & Ctx & Work & Verif & Pol
    Orch & CapHub & Work & Verif & Pol --> Bus

    Core --> DB & FS & Keychain & Agents & Caps & Sandbox
```

---

## 2. Stack Tecnológico Oficial

| Capa | Tecnología | Responsabilidad |
| --- | --- | --- |
| **Core / Runtime** | Go `>= 1.27` | Dominio, DAG, scheduler, políticas, adapters, workspaces, verificación, API y Event Bus. |
| **Empaquetado Go** | Binario único `vflow` | Subcomandos: `daemon`, `tui`, `web`, `project`, `agents`, `capabilities`, `task`, `workflow`, `execution`, `approval`. |
| **CLI** | Cobra | Comandos automatizables para terminal y scripts. |
| **TUI** | Bubble Tea + Bubbles + Lipgloss | TUI operativa estilo `lazygit`/`k9s` (paneles, atajos `hjkl`, logs streaming, diffs resumidos, aprobaciones). |
| **Desktop Principal** | Tauri 2 (Rust shell mínimo) | Contenedor multiplataforma Linux-first, integración nativa restringida y conexión al daemon. |
| **Frontend Compartido** | React + TypeScript (`strict: true`) + Vite | UI compartida 100 % entre Tauri Desktop y Web UI local. |
| **Estilos y Componentes** | Tailwind CSS + shadcn/ui | Sistema visual "Engineering Mission Control" (oscuro por defecto + modo claro). |
| **Workflow Designer** | React Flow / XYFlow | Editor visual completo tipo n8n con los 10 tipos de nodos y drag-and-drop desacoplado del Core. |
| **Estado UI / Datos** | Zustand + TanStack Query | Estado local (paneles, selección, filtros, i18n) y sincronización/caché con REST + WS. |
| **Diffs y Terminal UI** | Diff viewer (unified/side-by-side) + ANSI/Event timeline | Inspección de código con syntax highlighting, eventos estructurados filtrables y salida ANSI cruda. |
| **Monorepo JS y Lint** | Bun `>= 1.4` (workspaces) + Biome | Gestor de paquetes, scripts, tests rápidos y lint/format unificado. |
| **Contratos** | OpenAPI 3.1 + JSON Schema (`oapi-codegen` + `openapi-typescript`) | Fuente única de verdad para API REST, eventos WebSocket y esquemas de workflows/manifests. |
| **Persistencia** | SQLite pure-Go (`modernc.org/sqlite`) + WAL + FTS5 + `sqlc` + Goose | Estado transaccional, búsqueda full-text, consultas tipadas y migraciones inmutables. |
| **Secretos** | `env://` + `libsecret-1` (Linux) | Referencias seguras y keychain del SO con fallback controlado; cero secretos en plano. |
| **Pruebas** | `go test -race`, Testify, Vitest/Bun test, Playwright | Unit (TDD), contract tests, integración, seguridad y E2E. |

---

## 3. Modelo de Dominio Unificado

Para resolver la separación entre `Task/Run` y `Workflow/Execution`, V-Flow adopta un **modelo unificado de 4 niveles** desde el diseño del dominio:

```mermaid
flowchart LR
    P["Project"] --> WF["Workflow\n(Plantilla DAG versionada)"]
    WF --> EX["Execution\n(Instancia de corrida del grafo)"]
    P --> T["Task\n(Nodo o unidad ejecutable)"]
    EX --> T
    T --> DEP["TaskDependency\n(Aristas DAG sin ciclos)"]
    T --> R["Run\n(Intento individual de ejecución)"]
    R --> W["Workspace\n(Git worktree + branch)"]
    R --> A["Agent\n(Adaptador asignado)"]
    R --> VR["VerificationReport\n(Evidencias + checks)"]
    R --> AP["Approval\n(Gates humanos auditables)"]
```

- **Workflow:** Definición declarativa y versionada (YAML/JSON) de un grafo con nodos, entradas/salidas, dependencias, políticas y recuperación. Independiente de React Flow (ADR-005).
- **Execution:** Instancia concreta de ejecución de un `Workflow` (o de un conjunto de tareas agrupadas) en un proyecto. Mantiene estado global, variables de sesión y trazabilidad.
- **Task:** Unidad de trabajo ejecutable con objetivo, criterios de aceptación, prioridad, dependencias (`TaskDependency`) y capacidades requeridas. Puede existir vinculada a una `Execution` o crearse directamente como tarea individual (que el Core envuelve internamente en una `Execution` ligera para mantener un solo motor).
- **Run:** Cada intento real de ejecutar una `Task` con un `Agent` en un `Workspace`. Permite reintentos, historial completo de intentos fallidos/interrumpidos y auditoría exacta.

### Máquina de Estados de `Task` y `Run`

Las transiciones se validan de forma determinista en `internal/domain`:

- **Flujo principal de Task:** `draft → planned → ready → assigned → running → verifying → succeeded`.
- **Estados alternativos válidos:** `blocked`, `needs_approval`, `retrying`, `interrupted`, `failed`, `cancelled`.
- **Regla de verificación:** Ninguna tarea puede pasar de `running` a `succeeded` sin transitar por `verifying` y registrar un `VerificationReport` (salvo que una política explícita del proyecto defina una verificación mínima de diff review).
- **Recuperación tras crash (ADR-006):** Al iniciar `vflow daemon`, cualquier `Run` en estado `running` o `verifying` sin proceso vivo se transiciona automáticamente a `interrupted` y la tarea pasa a `needs_approval`, preservando su `Workspace` (worktree) y diff parcial para decisión humana (reanudar, reintentar o descartar).

---

## 4. Subsistemas del Core (`internal/`)

### 4.1 Orchestrator, Planner y Scheduler
- **Planner (Modo Dual):**
  1. *Manual / Plantilla:* creación directa de tareas/dependencias o carga de un `Workflow` YAML/JSON.
  2. *Plan with Agent:* invoca un agente CLI registrado en modo de solo lectura/planificación para producir un borrador estructurado (JSON/YAML validado contra JSON Schema) con tareas, dependencias y criterios de aceptación. El borrador siempre pasa por revisión y aprobación humana antes de pasar a `ready`.
- **DAG Validator:** verifica aciclicidad (detección de ciclos en $O(V+E)$), integridad de referencias y compatibilidad de entradas/salidas entre nodos.
- **Workflow Engine (10 nodos estándar):** soporta de forma nativa los 10 nodos del Anexo v1.1:
  1. `Trigger` (inicio manual o por evento permitido)
  2. `Agent` (ejecución vía adaptador de agente)
  3. `Task` (creación/asignación/actualización de tarea)
  4. `Condition` (evaluación determinista de expresión/estado para bifurcación)
  5. `Parallel / Merge` (fan-out concurrente con `max_concurrency` y sincronización)
  6. `Capability Resolver` (resolución determinista de conjunto mínimo autorizado)
  7. `Approval / Human Input` (pausa durable con payload contextual para decisión humana)
  8. `Verification` (disparo del `Verification Engine` y evaluación de umbrales)
  9. `Git Operation` (creación de worktree, branch, patch, cherry-pick o merge controlado)
  10. `End` (cierre de ejecución y publicación de informe final)
- **Scheduler:** selecciona tareas `ready` respetando `max_concurrency` (default `2`, configurable a `1` o `N`), afinidad de capacidades, presupuestos y disponibilidad de agentes. Si un agente no está disponible o falla por entorno, bloquea la tarea y propone un candidato compatible solicitando aprobación explícita antes de cambiar de proveedor/modelo.

### 4.2 Agent Registry y Adaptadores (`adapters/agents/`)
Contrato uniforme de dominio (`AgentAdapter`):
`Detect()`, `Describe()`, `ValidateConfig()`, `StartRun()`, `StreamEvents()`, `CancelRun()`, `HealthCheck()`.

- **Base compartida de subprocesos CLI (`adapters/agents/clibase`):** gestión de procesos hijos, `cwd` fijado al worktree, entorno filtrado (sin fugas de secretos), streaming línea a línea de `stdout`/`stderr`, captura de códigos de salida, timeouts duros, cancelación limpia (`SIGTERM` → grace period → `SIGKILL` al grupo de procesos) y parser enchufable de métricas *best-effort* de tokens/coste.
- **Adaptadores del MVP:**
  - `opencode` (OpenCode CLI)
  - `claude` (Claude Code CLI)
  - `codex` (Codex CLI)
  - `gemini` (Gemini CLI)
  - `generic-cli` (plantilla configurable de comando, args y parsers)
  - `mock` (`MockAdapter` determinista obligatorio para tests E2E, CI y desarrollo offline de UI/TUI sin consumo de tokens)

### 4.3 Capability Hub Completo (`internal/capability/` + `adapters/{mcp,hooks,tools}/`)
Gobierna las **7 categorías** como ciudadanos de primera clase:
1. **Skill** (formato abierto Agent Skills en Markdown con frontmatter YAML)
2. **Project Skill** (skills propias del repositorio)
3. **Hook** (nativos del Core: `before_plan`, `after_plan`, `before_task`, `after_task`, `before_tool`, `after_tool`, `before_integrate`, `on_failure`, con límite de profundidad anti-recursión + adaptadores de lectura/mapeo para hooks externos sin apropiarse ni sobreescribir su configuración)
4. **MCP Server** (registro de transport `stdio`/HTTP local, inspección de `tools`/`resources`/`prompts`, conexión bajo demanda solo cuando una tarea autorizada lo necesita, allowlist de tools, límites de tamaño/timeout)
5. **Rule / Instruction** (`AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, reglas `.vflow/`)
6. **Tool** (operaciones ejecutables con esquema I/O, permisos y efectos secundarios)
7. **Extension** (paquetes con versión de API, dependencias, origen y permisos declarados; modelo interno en MVP listo para empaquetado futuro)

**Ecosistemas escaneados por el Discovery Engine:**
- Estándares abiertos y V-Flow: `AGENTS.md`, `.agents/skills/`, `.vflow/`, `.mcp.json`
- Claude Code: `CLAUDE.md`, `.claude/`, `~/.claude/`
- OpenCode: `.opencode/`, `opencode.json`, `~/.config/opencode/`
- Codex CLI: `.codex/`, `~/.codex/`
- Gemini CLI / Antigravity: `GEMINI.md`, `.gemini/`, `~/.gemini/`

**Resolución de precedencia en 5 capas (nunca "el último gana"):**
1. Denegaciones de seguridad y cuarentena (inmutables)
2. Políticas obligatorias del proyecto (`.vflow/policy.yaml`)
3. Permisos explícitos de tarea / sesión
4. Matriz de compatibilidad del agente
5. Preferencias y defaults globales (`~/.config/vflow/`)

**Ciclo de confianza:** todo recurso nuevo o cuyo SHA-256 cambió pasa a `quarantined` y requiere inspección y aprobación humana antes de poder vincularse a una tarea.

### 4.4 Context Manager (`internal/context/`)
Segmenta el contexto en 5 capas (`Project`, `Task`, `Agent`, `Session`, `Retrieved`) para minimizar tokens y ruido.
- Define puertos puros: `MemoryProvider` y `CodeIntelligenceProvider`.
- Implementación incluida en el MVP: `LocalIndexProvider` (árbol de repositorio filtrado por `.gitignore`, detección de stack, archivos clave, `git status`/diff y búsqueda FTS5 sobre tareas/eventos).
- Adaptadores futuros plug-and-play: **Engram** y **CodeGraph**. Todo contenido recuperado se etiqueta como datos no confiables (`untrusted_context`).

### 4.5 Workspace Manager (`internal/workspace/`)
- Exige repositorio Git en el MVP.
- **Dirty Working Tree Guard:** detecta rama, `HEAD` y cambios locales sin commitear. Si el árbol principal está sucio, **pausa y solicita decisión explícita del usuario** (crear worktree desde `HEAD` ignorando cambios sucios o abortar para commitear/stashear); jamás modifica el árbol principal.
- Crea un worktree y rama aislada por `Task`/`Run` (`vflow/<task-slug>-<run-short-id>`) bajo el directorio de datos de V-Flow o ruta configurada.
- Captura archivos tocados, diff estructurado (`git diff`), commits y artefactos.
- **Integración controlada tras aprobación:** soporta `merge`, `cherry-pick`, aplicar patch o dejar la rama lista para PR.

### 4.6 Verification Engine (`internal/verification/`)
Ejecuta verificaciones independientes y reproducibles sobre el worktree de cada `Run`:
- **Autodetección híbrida:** al registrar un proyecto, detecta stack (`go.mod`, `package.json`, `Cargo.toml`, `Makefile`, `pyproject.toml`, etc.) y genera un borrador editable en `.vflow/config.yaml`.
- **7 niveles soportados:** `static`, `build`, `unit`, `integration`, `security`, `acceptance`, `diff_review`.
- Produce un `VerificationReport` inmutable (`passed`, `failed`, `partial`, `blocked`), con comandos ejecutados, código de salida, duración, rutas a logs resumidos/completos, artefactos y checklist de criterios de aceptación.

### 4.7 Policy, Security y Audit Engine (`internal/policy/` + `internal/security/`)
- **Autonomía:** `manual`, `supervised` (default en MVP) y `auto_limited`.
- **Gates de aprobación obligatorios en modo Supervisado:**
  1. Integración de cambios al repo base (`merge`, `cherry-pick`, patch).
  2. Activación/confianza de una capability nueva o modificada en cuarentena.
  3. Habilitación/invocación de tools MCP con permisos de escritura, red externa o datos sensibles.
  4. Cambio de agente/proveedor de respaldo (fallback).
  5. Resolución de árbol Git sucio antes de crear un worktree.
- **Secretos:** interfaz `SecretStore` implementada con referencias `env://VAR` + `libsecret` en Linux (con fallback explícito a env vars si no hay keyring activo) y redactor automático de secretos en logs y eventos.
- **Aislamiento:** puerto `ExecutionSandbox` implementado en MVP con `WorktreeProcessSandbox` (worktree + `cwd` estricto + env filtrado + timeout + kill de process group), diseñado para enchufar `BubblewrapSandbox` (`bwrap`) o `DockerSandbox` sin cambiar el dominio.
- **Audit Trail:** tabla inmutable de auditoría con `actor`, `resource`, `action`, `policy_decision`, `approval_id`, `result`, `correlation_id` y `timestamp`.

---

## 5. Persistencia, Manifiestos y Almacenamiento Local

### 5.1 Directorios Estándar (XDG en Linux)
- **Configuración global:** `~/.config/vflow/` (`config.yaml`, `agents.yaml`, `policy.yaml`, `auth.token` con permisos `0600`).
- **Datos persistentes:** `~/.local/share/vflow/`
  - `vflow.db` (SQLite con `WAL`, `foreign_keys=ON`, `busy_timeout=5000` y tablas virtuales `FTS5`)
  - `artifacts/<project_id>/<run_id>/` (logs completos, diffs, reportes extensos referenciados por ruta y SHA-256 en SQLite)
  - `worktrees/<project_id>/<run_id>/` (worktrees gestionados)
- **Configuración versionada por proyecto:** `<repo>/.vflow/`
  - `config.yaml` (stack, comandos de verificación, defaults del proyecto)
  - `policy.yaml` (reglas de seguridad, allowlists, modo de autonomía)
  - `workflows/*.yaml` (plantillas de workflows declarativos)
  - `skills/<name>/SKILL.md` y `rules/*.md` (Markdown con frontmatter YAML)

### 5.2 Modelo Relacional Principal (SQLite + `sqlc` + Goose)
Entidades normalizadas con migraciones versionadas inmutables en `migrations/`:
`projects`, `workflows`, `executions`, `tasks`, `task_dependencies`, `runs`, `agents`, `agent_adapters`, `capabilities`, `capability_bindings`, `workspaces`, `tool_invocations`, `verification_reports`, `policies`, `approvals`, `events`, `audit_logs` + índices FTS5 (`tasks_fts`, `events_fts`, `capabilities_fts`).

---

## 6. Comunicación Local y Contratos (`packages/contracts/`)

- **Listener por defecto:** `127.0.0.1:47890` (configurable). Nunca `0.0.0.0` por defecto.
- **Seguridad HTTP/WS:**
  - Header `Authorization: Bearer <local-token>` (generado aleatoriamente y almacenado con permisos `0600` en `~/.config/vflow/auth.token`).
  - Validación estricta de `Origin` (solo orígenes permitidos de Tauri `tauri://localhost` / `http://tauri.localhost` y Web local `http://127.0.0.1:*` / `http://localhost:*`) y protección CSRF para clientes navegador.
- **API REST v1 (núcleo):**
  - `/api/v1/health`, `/api/v1/projects`, `/api/v1/discovery/scan`
  - `/api/v1/agents`, `/api/v1/agents/{id}/health`
  - `/api/v1/capabilities`, `/api/v1/capabilities/{id}/trust`, `/api/v1/capabilities/{id}/bindings`
  - `/api/v1/workflows`, `/api/v1/workflows/{id}/validate`, `/api/v1/workflows/{id}/run`
  - `/api/v1/executions`, `/api/v1/executions/{id}/cancel`
  - `/api/v1/tasks`, `/api/v1/tasks/{id}/plan`, `/api/v1/runs`, `/api/v1/runs/{id}/cancel`, `/api/v1/runs/{id}/report`, `/api/v1/runs/{id}/diff`, `/api/v1/runs/{id}/integrate`
  - `/api/v1/approvals`, `/api/v1/approvals/{id}/decide`
  - `/api/v1/audit`
- **WebSocket `/api/v1/events/ws`:**
  - Cada evento contiene `seq` (monotónico), `id`, `timestamp`, `project_id`, `execution_id`, `run_id`, `actor`, `type`, `payload` y `correlation_id`.
  - Reconexión automática con parámetro `?after_seq=<N>` para reanudar sin pérdida de eventos y heartbeats (`ping`/`pong`).
- **Generación automática:**
  - `packages/contracts/openapi.yaml` + `packages/contracts/schemas/*.json`
  - Go: `oapi-codegen` → `internal/transport/http/gen/`
  - TypeScript: `openapi-typescript` → `packages/api-client/src/gen/`

---

## 7. Arquitectura Visual: Desktop (Tauri), Web y TUI (Bubble Tea)

### 7.1 Frontend Compartido (Desktop Tauri 2 Principal + Web Local)
El 100 % de las vistas y lógica de presentación vive en `packages/ui` y `apps/web` (Vite + React + TypeScript). `apps/desktop` envuelve exactamente ese bundle dentro de Tauri 2 (con permisos mínimos para abrir carpetas locales, gestión de ventana y ciclo de vida opcional de arranque del daemon si no está corriendo). Además, `vflow web` sirve ese mismo bundle estático desde el daemon o servidor local en `127.0.0.1`.

- **Identidad visual — "Engineering Mission Control":**
  - Tema **oscuro por defecto** (superficies carbón neutras `#0B0D10` / `#11151B` / `#181D25`, bordes sutiles de 1 px, alto contraste legible) con **toggle a modo claro**.
  - **Semántica de color estricta por estado:** `running` (azul/cian animado sutil), `verifying` (violeta/índigo), `needs_approval` (ámbar destacado imposible de ocultar), `succeeded` (esmeralda), `failed`/`quarantined` (rojo carmesí), `interrupted`/`blocked` (naranja).
  - **Tipografía:** Sans geométrica limpia para navegación/títulos + **Monospace** para comandos, hashes SHA-256, ramas Git, logs, JSON y diffs.
  - **Command Palette (`Ctrl+K`):** acceso instantáneo a proyectos, crear tareas, ejecutar workflows, abrir aprobaciones pendientes, lanzar discovery o navegar vistas.
  - **Internacionalización (`i18n`):** diccionario tipado `en` / `es` desde el arranque.
- **Estructura de layout (7 secciones cohesivas):**
  1. `Overview`: KPIs operativos, ejecuciones activas, banner persistente de aprobaciones pendientes, salud de agentes y actividad reciente.
  2. `Projects & Workspaces`: registro de repos Git, stack detectado, estado de worktrees, alertas de árbol sucio y configuración `.vflow/`.
  3. `Tasks & Execution Monitor`: vista Kanban / lista + DAG en vivo, **Timeline estructurado filtrable** (tool calls, policy decisions, verification checks) + **pestaña de consola ANSI cruda**, **Visor de Diffs** (unified y side-by-side con syntax highlighting y árbol de archivos) + panel de **VerificationReport** y acciones de Aprobar/Rechazar/Integrar.
  4. `Workflows` (**Workflow Designer con React Flow / XYFlow**): paleta arrastrable con los **10 tipos de nodos**, canvas con zoom/minimap/auto-layout, inspector lateral de propiedades del nodo (capacidades, timeout, retries, aprobación, condición), sincronización bidireccional con vista YAML/JSON, validación en vivo contra el Core y botón Run.
  5. `Agents`: inventario de adaptadores (`opencode`, `claude`, `codex`, `gemini`, `generic-cli`, `mock`), versión detectada, capacidades reales, health check bajo demanda y pruebas de configuración.
  6. `Capability Hub`: catálogo filtrado por las 7 categorías, badges de `scope` y `origin`, estado de confianza (`trusted`, `quarantined`, `blocked`), diff de hash cuando una capability cambia, matriz de compatibilidad con agentes, inspector de permisos y allowlist de tools MCP.
  7. `Settings & Audit Log`: políticas por ámbito, modo de autonomía, presupuestos/límites, gestión segura de referencias a secretos, idioma/tema y tabla buscable del Audit Trail.

### 7.2 TUI Operativa (`vflow tui` — Bubble Tea)
Diseñada al estilo **`lazygit` / `k9s`** como cliente nativo de terminal conectado por REST + WebSocket al mismo daemon:
- **Navegación 100 % teclado:** `h/j/k/l` o flechas para navegar paneles/listas, `Tab`/`Shift+Tab` para cambiar de foco, `1..6` para vistas principales (`Projects`, `Executions/Tasks`, `Approvals`, `Agents`, `Capabilities`, `Audit`), `/` para filtrar, `?` para ayuda y barra inferior contextual con atajos activos.
- **Estética Lipgloss:** paleta oscura coherente con el lenguaje semántico de Desktop/Web (mismos colores de estado y badges).
- **Capacidades operativas:**
  - Explorar proyectos y lanzar discovery.
  - Crear/lanzar tareas o ejecutar workflows existentes por nombre.
  - Seguir logs y eventos en tiempo real (panel split con scroll y auto-follow).
  - Revisar diffs resumidos por archivo y estado del `VerificationReport`.
  - Aprobar o rechazar gates pendientes (`a` aprobar / `r` rechazar con detalle de riesgo) y cancelar/reanudar runs (`c`).
  - No replica el lienzo visual drag-and-drop de nodos (usa definiciones YAML/workflows del Core).

---

## 8. Topología del Monorepo (Progresivo)

Documentamos la topología completa, pero **en el MVP creamos físicamente solo los directorios activos** (sin cascarones vacíos como `apps/vscode`):

```text
v-flow/
├── AGENTS.md
├── constitution.md
├── architecture.md
├── Makefile
├── go.mod
├── package.json                 # Bun workspaces root
├── biome.json                   # Lint y formato TS/React
├── sqlc.yaml                    # Generación SQL tipada
├── cmd/
│   └── vflow/                   # Entrypoint único (daemon, tui, web, CLI Cobra)
├── internal/
│   ├── domain/                  # Entidades puras, DAG, máquina de estados, puertos
│   ├── application/             # Casos de uso y servicios de aplicación
│   ├── orchestrator/            # Planner, Execution Controller, Workflow Engine
│   ├── scheduler/               # Cola de tareas, max_concurrency, fallback
│   ├── capability/              # Discovery, Registry, Compatibility, Resolver, Trust
│   ├── context/                 # Context Manager + LocalIndexProvider
│   ├── workspace/               # Git worktrees, dirty guard, diff, integración
│   ├── verification/            # Autodetección, runners de checks, VerificationReport
│   ├── policy/                  # Precedencia 5 capas, Approval Gates, Budgets, Audit
│   ├── security/                # SecretStore (env + libsecret), redactor, Sandbox port
│   ├── events/                  # Event Bus + secuencia + persistencia/streaming
│   ├── storage/                 # SQLite WAL+FTS5, queries sqlc, store de artefactos
│   ├── transport/               # HTTP REST (oapi-codegen), WebSocket, Auth/Origin/CSRF
│   └── tui/                     # Bubble Tea TUI operativa (paneles, estilos Lipgloss)
├── adapters/
│   ├── agents/                  # clibase, opencode, claude, codex, gemini, generic, mock
│   ├── mcp/                     # Cliente MCP, discovery, inspector y allowlist
│   ├── hooks/                   # Ejecutor de hooks nativos y lectores externos
│   └── tools/                   # Tools internas del Core
├── migrations/                  # Migraciones SQL inmutables (Goose)
├── packages/
│   ├── contracts/               # OpenAPI 3.1 + JSON Schemas (workflows, events, manifests)
│   ├── api-client/              # Cliente REST + WS tipado (openapi-typescript)
│   ├── ui/                      # Sistema de diseño Mission Control + i18n + Diff/Log/Flow UI
│   └── workflow-schema/         # Adaptador bidireccional Workflow Schema <-> React Flow
├── apps/
│   ├── web/                     # SPA React + Vite (servida por vflow web y reutilizada por Desktop)
│   └── desktop/                 # Shell Tauri 2 (src-tauri/ mínimo envolviendo apps/web)
│   # (Post-MVP: apps/vscode/)
├── docs/
│   └── decisions/               # ADRs numerados
├── specs/
│   └── 001-mvp/                 # spec.md, plan.md, tasks.md
├── scripts/                     # Scripts de generación y verificación
└── test/                        # Suites de integración, seguridad y E2E
```

---

## 9. Registro de Decisiones Arquitectónicas (ADRs)

Todas las decisiones clave y los ADRs pendientes del diseño original están formalizados en [docs/decisions/README.md](docs/decisions/README.md):

- [ADR-001](docs/decisions/ADR-001-core-go-modular-monolith-single-binary.md): Core Go como monolito modular hexagonal, binario único `vflow` y daemon independiente.
- [ADR-002](docs/decisions/ADR-002-multimodal-interfaces-tauri-web-tui.md): Frontend React compartido (Tauri 2 Desktop principal + Web local), TUI Bubble Tea operativa y toolchain Bun + Biome.
- [ADR-003](docs/decisions/ADR-003-local-api-rest-websocket-contract-first.md): API local REST + WebSocket en `127.0.0.1` con autenticación local, Origin/CSRF y contract-first OpenAPI/JSON Schema.
- [ADR-004](docs/decisions/ADR-004-sqlite-pure-go-sqlc-goose.md): Persistencia SQLite pure-Go (`modernc.org/sqlite`), WAL + FTS5, `sqlc`, Goose y escritura exclusiva en el Core.
- [ADR-005](docs/decisions/ADR-005-unified-domain-and-decoupled-workflow-schema.md): Modelo unificado `Workflow → Execution → Task → Run`, esquema desacoplado de React Flow y motor propio de 10 nodos en Go.
- [ADR-006](docs/decisions/ADR-006-durable-execution-and-safe-crash-recovery.md): Ejecución durable desacoplada de la GUI y recuperación segura tras crash.
- [ADR-007](docs/decisions/ADR-007-agent-adapters-cli-runner-and-mock.md): Adaptadores agnósticos de agentes sobre base CLI común, `MockAdapter` obligatorio, Planner dual y fallback con aprobación.
- [ADR-008](docs/decisions/ADR-008-security-trust-quarantine-secrets-isolation.md): Seguridad por diseño: Capability Hub con cuarentena, secretos `env://` + `libsecret`, `ExecutionSandbox` y Core 100 % offline.
- [ADR-009](docs/decisions/ADR-009-config-manifests-and-xdg-storage.md): Manifiestos YAML + Markdown con frontmatter en `.vflow/` y rutas globales estándar XDG.
