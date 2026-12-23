# ADR-004: Persistencia SQLite Pure-Go (`modernc.org/sqlite`), WAL + FTS5, `sqlc` y Goose

- **Estado:** Aceptado
- **Fecha:** 2026-12-23
- **Resuelve:** ADR-004 del Anexo v1.1.

## Contexto

V-Flow es local-first y necesita persistencia transaccional confiable, búsqueda full-text sobre tareas/eventos/capacidades, evolución segura del esquema y compilación limpia en Go sin los problemas de CGO al cross-compilar.

## Decisión

1. Usar **SQLite** mediante el driver pure-Go **`modernc.org/sqlite`** (CGO deshabilitado en el Core) con `PRAGMA journal_mode=WAL`, `PRAGMA foreign_keys=ON`, `PRAGMA busy_timeout=5000` y extensión **FTS5** habilitada.
2. Usar **`sqlc`** para generar código Go fuertemente tipado a partir de consultas SQL explícitas (`internal/storage/queries/`).
3. Gestionar la evolución del esquema con **Goose** en `migrations/`, bajo la regla constitucional de **migraciones inmutables** (jamás editar migraciones aplicadas).
4. **`vflow daemon` es el único escritor de SQLite.**
5. Los logs extensos, diffs completos y artefactos pesados se almacenan en el sistema de archivos (`~/.local/share/vflow/artifacts/`) y SQLite guarda únicamente rutas relativas, metadatos y hashes SHA-256.

## Consecuencias

- **Positivas:** Builds estáticos rápidos y portables sin CGO, seguridad en tiempo de compilación sobre queries SQL, base ligera y rápida, y prevención de corrupción por múltiples escritores.
- **Compromisos:** Requiere mantener sincronizadas las consultas `sqlc` con las migraciones Goose mediante `make generate-sqlc`.
