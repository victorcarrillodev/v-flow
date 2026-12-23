# ADR-001: Core Go en Monolito Modular, Binario Único `vflow` y Daemon Independiente

- **Estado:** Aceptado
- **Fecha:** 2026-12-23
- **Resuelve:** ADR pendiente #1 de la especificación técnica v1.0 y ADR-001 del Anexo v1.1.

## Contexto

V-Flow necesita coordinar procesos locales, Git worktrees, SQLite, Event Bus, políticas y múltiples interfaces (Desktop, Web, TUI, CLI) sin duplicar lógica ni introducir complejidad prematura de microservicios. Además, se debía decidir si empaquetar dos binarios (`vflow` + `vflowd`) o uno solo, y si el Core corre como daemon independiente o como sidecar de Tauri.

## Decisión

1. Implementar todo el Core en **Go** como un **monolito modular con arquitectura hexagonal** (`internal/domain` puro, `internal/application`, adaptadores desacoplados).
2. Distribuir un **único binario Go** llamado `vflow` con subcomandos: `vflow daemon`, `vflow tui`, `vflow web`, `vflow project`, `vflow agents`, `vflow capabilities`, `vflow task`, `vflow workflow`, `vflow execution`, `vflow approval`.
3. Ejecutar `vflow daemon` como **proceso local independiente y persistente**, arrancable manualmente, vía `systemd --user` o bajo demanda desde CLI/TUI/Web/Desktop. El cierre de cualquier interfaz nunca detiene el daemon ni sus ejecuciones activas.

## Consecuencias

- **Positivas:** Instalación y versionado triviales (un solo binario sincronizado), cero desajuste entre CLI/TUI y daemon, excelente concurrencia en Go y arquitectura limpia sin microservicios ni Redis/Kafka.
- **Compromisos:** El binario incluye las dependencias de CLI (Cobra) y TUI (Bubble Tea), aumentando levemente su tamaño respecto a un daemon mínimo, lo cual es aceptable para una herramienta local de desarrollo.
