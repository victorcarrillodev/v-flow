# ADR-002: Interfaces Multimodales (Desktop Tauri 2 Principal, Web Local, TUI Bubble Tea) y Toolchain Bun + Biome

- **Estado:** Aceptado
- **Fecha:** 2026-12-23
- **Resuelve:** ADR-002 del Anexo v1.1 y prioridad de interfaces del MVP.

## Contexto

V-Flow debe ser operable tanto desde una experiencia visual rica de escritorio/navegador como desde terminal sin duplicar lógica de negocio ni crear dos frontends distintos. El entorno local Linux ya cuenta con `rustc 1.100`, `webkit2gtk-4.1` y `bun 1.4.5`.

## Decisión

1. **Frontend único compartido** en `React + TypeScript (strict: true) + Vite + Tailwind CSS + shadcn/ui + React Flow/XYFlow + Zustand + TanStack Query` con soporte **i18n** (`en` / `es`).
2. **Tauri 2 Desktop (`apps/desktop`)** es la **interfaz visual principal** del MVP para operar y probar V-Flow de forma nativa, envolviendo el mismo frontend (`apps/web` + `packages/ui`) con un shell Rust mínimo sin lógica de negocio.
3. **Web UI local (`vflow web`)** sirve exactamente el mismo frontend compilado en navegador contra `vflow daemon` sin backend paralelo.
4. **TUI operativa (`vflow tui`)** construida en Go con **Bubble Tea + Lipgloss** al estilo `lazygit`/`k9s` (navegación `hjkl`, logs streaming, diffs resumidos, lanzamiento de tareas/workflows y aprobaciones).
5. Usar **Bun** para workspaces/scripts/tests de JS/TS y **Biome** como linter y formateador único.
6. Adoptar un **monorepo progresivo**: documentar `apps/vscode/` en `architecture.md`, pero crear físicamente solo las carpetas activas del MVP.

## Consecuencias

- **Positivas:** Máxima reutilización visual entre Desktop y Web, experiencia rápida de terminal con TUI nativa, y toolchain frontend extremadamente veloz con Bun + Biome.
- **Compromisos:** Mantener compilación Tauri en Linux desde el MVP exige disciplina para no mezclar APIs exclusivas de Tauri dentro de `packages/ui` (deben encapsularse tras una capa fina de capacidades de plataforma).
