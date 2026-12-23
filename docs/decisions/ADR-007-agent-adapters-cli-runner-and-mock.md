# ADR-007: Adaptadores de Agentes sobre Base CLI Común, `MockAdapter` Obligatorio y Planner Dual

- **Estado:** Aceptado
- **Fecha:** 2026-12-23
- **Resuelve:** ADR pendiente #2 de la v1.0 y ADR-007 del Anexo v1.1.

## Contexto

V-Flow debe soportar múltiples agentes CLI heterogéneos (OpenCode, Claude Code, Codex CLI, Gemini CLI y herramientas personalizadas) sin acoplar el dominio a ninguno, y permitir pruebas deterministas offline sin gastar tokens.

## Decisión

1. Definir un puerto único `AgentAdapter` en `internal/domain` (`Detect`, `Describe`, `ValidateConfig`, `StartRun`, `StreamEvents`, `CancelRun`, `HealthCheck`) donde cada adaptador declara sus capacidades reales y versión.
2. Construir una **base reutilizable de ejecución CLI** (`adapters/agents/clibase`) para gestión de subprocesos, `cwd`, env filtrado, streaming, cancelación de process groups y timeouts.
3. Implementar en el MVP los adaptadores: **`opencode`**, **`claude`**, **`codex`**, **`gemini`**, **`generic-cli`** (configurable) y un **`MockAdapter` determinista obligatorio** (capaz de modificar archivos en un worktree, emitir streaming y simular fallos/timeouts).
4. Implementar el **Planner en modo dual**: creación manual/plantilla de tareas + opción **"Plan with Agent"** que invoca un agente CLI registrado para generar un borrador de plan estructurado revisable por el usuario antes de ejecutar.
5. Garantizar límites deterministas en el Core (timeout, reintentos, concurrencia) y recolectar tokens/coste de forma *best-effort* cuando el adaptador los reporte.
6. Ante indisponibilidad o fallo de entorno de un agente, bloquear la tarea y sugerir un candidato compatible solicitando **aprobación humana explícita** antes de cambiar de proveedor/modelo.

## Consecuencias

- **Positivas:** Desarrollo y CI 100 % reproducibles sin coste de APIs gracias a `MockAdapter`, máxima cobertura de ecosistemas reales y flexibilidad para cualquier CLI futuro.
- **Compromisos:** Cada adaptador real deberá mantener contract tests actualizados ante cambios en los flags o formatos de salida de cada herramienta externa.
