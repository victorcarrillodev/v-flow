# ADR-006: Ejecución Durable Independiente de la UI y Recuperación Segura tras Crash

- **Estado:** Aceptado
- **Fecha:** 2026-12-23
- **Resuelve:** ADR-006 del Anexo v1.1 y requisito de recuperación (p. 12).

## Contexto

Las ejecuciones de agentes pueden durar varios minutos y realizar cambios en código o herramientas. Cerrar la ventana de Desktop/Web o la TUI no debe abortar trabajo en curso, y un fallo del proceso daemon no debe dejar el estado inconsistente ni re-ejecutar acciones con efectos secundarios sin supervisión.

## Decisión

1. Toda transición de estado de `Execution`, `Task`, `Run`, `Approval` y eventos relevantes se persiste de forma durable en SQLite (WAL) antes de confirmar avances.
2. El ciclo de vida de `vflow daemon` es independiente del de cualquier interfaz cliente.
3. Al iniciar `vflow daemon`, se ejecuta una rutina determinista de **reconciliación/recuperación**:
   - Cualquier `Run` que haya quedado en estado `running` o `verifying` se marca como `interrupted`.
   - Su `Task` asociada pasa a `needs_approval` con el motivo `daemon_crash_recovery`.
   - El `Workspace` (Git worktree) y cualquier diff o log parcial generado se **preservan intactos** para inspección.
   - El usuario decide explícitamente si **reanudar/reintentar** (en un nuevo `Run`), **inspeccionar e integrar** lo existente o **descartar y limpiar** el worktree.

## Consecuencias

- **Positivas:** Cero duplicación accidental de acciones destructivas o llamadas costosas tras un crash, y cero pérdida de trabajo ya producido por el agente en el worktree.
- **Compromisos:** Los runs interrumpidos requieren intervención humana para continuar en lugar de relanzarse silenciosamente.
