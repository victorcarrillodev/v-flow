# ADR-003: Comunicación Local REST + WebSocket en `127.0.0.1` y Desarrollo Contract-First

- **Estado:** Aceptado
- **Fecha:** 2026-12-23
- **Resuelve:** ADR-003 del Anexo v1.1.

## Contexto

CLI, TUI, Web local y Tauri Desktop deben comunicarse con `vflow daemon` de forma uniforme, segura y en tiempo real, evitando contratos desincronizados entre Go y TypeScript.

## Decisión

1. Usar **HTTP REST (`/api/v1/*`)** para comandos y consultas, y **WebSocket (`/api/v1/events/ws`)** para streaming ordenado de eventos, logs, aprobaciones y cambios de estado.
2. Enlazar el servidor exclusivamente a **`127.0.0.1`** (puerto configurable, default `47890`). Soporte de Unix Domain Sockets / Named Pipes queda abierto como transporte adicional futuro sin alterar la Application Layer.
3. Asegurar el endpoint local con **bearer token aleatorio** (almacenado en `~/.config/vflow/auth.token` con permisos `0600`), validación estricta de `Origin` y protección CSRF para clientes navegador.
4. Aplicar desarrollo **Contract-First**: `packages/contracts/openapi.yaml` (OpenAPI 3.1) y `packages/contracts/schemas/*.json` (JSON Schema) son la fuente única de verdad, generando código Go con **`oapi-codegen`** y tipos TypeScript con **`openapi-typescript`**.
5. Los eventos WebSocket llevan número de secuencia monotónico (`seq`) y soportan reconexión con `?after_seq=<N>` más heartbeats.

## Consecuencias

- **Positivas:** Un único protocolo para los 4 clientes del MVP, tipado extremo-a-extremo entre Go y TypeScript, y cero divergencias silenciosas de API.
- **Compromisos:** Cualquier cambio de API requiere editar primero OpenAPI/Schema y ejecutar `make generate-contracts` antes de implementar.
