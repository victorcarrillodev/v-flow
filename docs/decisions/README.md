# Registro de Decisiones Arquitectónicas (ADRs)

Este directorio contiene las decisiones arquitectónicas formales de **V-Flow** (`v-flow`). Toda decisión que afecte fronteras de dominio, persistencia, contratos, seguridad, interfaces o dependencias pesadas debe quedar registrada aquí.

| ID | Título | Estado |
| --- | --- | --- |
| [ADR-001](ADR-001-core-go-modular-monolith-single-binary.md) | Core Go en monolito modular, binario único `vflow` y daemon independiente | Aceptado |
| [ADR-002](ADR-002-multimodal-interfaces-tauri-web-tui.md) | Interfaces multimodales: Desktop Tauri 2 principal, Web local compartida, TUI Bubble Tea y Bun + Biome | Aceptado |
| [ADR-003](ADR-003-local-api-rest-websocket-contract-first.md) | Comunicación local REST + WebSocket en `127.0.0.1` y desarrollo Contract-First | Aceptado |
| [ADR-004](ADR-004-sqlite-pure-go-sqlc-goose.md) | SQLite pure-Go (`modernc.org/sqlite`), WAL + FTS5, `sqlc` y Goose con escritor único | Aceptado |
| [ADR-005](ADR-005-unified-domain-and-decoupled-workflow-schema.md) | Dominio unificado `Workflow → Execution → Task → Run` y esquema desacoplado de React Flow | Aceptado |
| [ADR-006](ADR-006-durable-execution-and-safe-crash-recovery.md) | Ejecución durable independiente de la UI y recuperación segura tras crash | Aceptado |
| [ADR-007](ADR-007-agent-adapters-cli-runner-and-mock.md) | Adaptadores de agentes sobre base CLI común, `MockAdapter` obligatorio y Planner dual | Aceptado |
| [ADR-008](ADR-008-security-trust-quarantine-secrets-isolation.md) | Modelo de confianza, cuarentena, secretos (`env://` + `libsecret`), aislamiento y Core offline | Aceptado |
| [ADR-009](ADR-009-config-manifests-and-xdg-storage.md) | Formato de manifiestos (YAML + Markdown frontmatter) y almacenamiento XDG | Aceptado |
| [ADR-010](ADR-010-spec002-design-system-radix-offline-fonts-and-playwright.md) | Sistema de Diseño (Radix UI / `shadcn/ui`), Fuentes Offline y Playwright E2E | Aceptado |
