# ADR-005: Modelo Unificado `Workflow → Execution → Task → Run` y Esquema Desacoplado de React Flow

- **Estado:** Aceptado
- **Fecha:** 2026-12-23
- **Resuelve:** Tensión conceptual entre Spec v1.0 (`Task/Run`) y Anexo v1.1 (`Workflow/Execution`), más ADR-005 del Anexo.

## Contexto

La especificación original modelaba `Task` + `Run`, mientras que el anexo multimodal introdujo `Workflow` + `Execution` y un Workflow Designer visual con React Flow / XYFlow de 10 nodos. Es vital unificar ambos conceptos sin acoplar el motor de ejecución al editor visual ni introducir motores externos prematuros como Temporal.

## Decisión

1. Adoptar un **modelo de dominio unificado** de 4 entidades:
   - `Workflow`: definición declarativa versionada de un grafo DAG (YAML/JSON).
   - `Execution`: instancia de corrida de un grafo o grupo de tareas en un proyecto.
   - `Task`: unidad ejecutable dentro de una `Execution` (o creada directamente, envuelta en una `Execution` ligera).
   - `Run`: intento concreto de ejecución de una `Task` por un `Agent` en un `Workspace`.
2. Construir un **motor propio en Go** para DAG, scheduler con concurrencia real configurable (`max_concurrency=2` por defecto), máquina de estados y soporte nativo de los **10 tipos de nodos** (`Trigger`, `Agent`, `Task`, `Condition`, `Parallel / Merge`, `Capability Resolver`, `Approval / Human Input`, `Verification`, `Git Operation`, `End`).
3. Mantener el **Workflow Schema** (JSON Schema versionado en `packages/contracts`) completamente independiente de React Flow. Las coordenadas visuales (`layout` / posiciones X,Y) se guardan en metadatos de presentación opcionales que el Core ignora al ejecutar.
4. Implementar el adaptador bidireccional `WorkflowSchema <-> ReactFlowGraph` en `packages/workflow-schema`.

## Consecuencias

- **Positivas:** Un mismo motor ejecuta tareas simples, DAGs paralelos y workflows visuales complejos; un workflow creado en Desktop se valida y ejecuta idénticamente desde CLI/TUI/API.
- **Compromisos:** Requiere diseñar cuidadosamente el esquema versionado y sus validadores desde las primeras iteraciones.
