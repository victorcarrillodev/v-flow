# ADR-010: Sistema de Diseño (Radix UI / `shadcn/ui`), Fuentes Offline y Playwright E2E

- **Estado:** Aceptado
- **Fecha:** 2026-12-23
- **Spec asociada:** [Spec 002 — Hardening y Sistema de Diseño](../../specs/002-hardening-and-design-system/spec.md)

## Contexto

La auditoría de Baseline v0.1 detectó tres carencias estructurales en el frontend compartido (`packages/ui`, `apps/web`, `apps/desktop`):
1. Los componentes artesanales carecían de manejo accesible de foco, teclado y overlays (por ejemplo `CommandPalette` no cerraba con `Escape` y no existían diálogos, tooltips, selects ni toasts accesibles).
2. `tokens.css` declaraba `IBM Plex Sans` y `JetBrains Mono` sin empaquetarlas, incumpliendo el principio offline (Constitución P1) o cayendo en fuentes genéricas del SO.
3. No existía suite E2E real de navegador ni verificación visual automatizada.

## Decisión

1. Adoptar primitivos accesibles de **Radix UI / `shadcn/ui`** (`@radix-ui/react-dialog`, `tabs`, `select`, `tooltip`, `dropdown-menu`) junto con `clsx` y `tailwind-merge` en `packages/ui`, con `@source "../../../packages/ui/src";` en `apps/web/src/index.css`.
2. Empaquetar **`@fontsource/ibm-plex-sans`** y **`@fontsource/jetbrains-mono`** localmente en el bundle (WOFF2 offline, cero llamadas a CDN).
3. Incorporar **`@playwright/test`** como `devDependency` para ejecutar `bun run test:e2e` contra un `vflow daemon` aislado y `MockAdapter`, con capturas visuales en oscuro/claro (`960×640` y `1360×860`).

## Consecuencias

- Accesibilidad WCAG 2.2 AA consistente en diálogos, focus traps, tooltips, selects y menús.
- Identidad visual **Linear / Raycast Precision Dark** idéntica 100 % offline en Linux, macOS y Windows.
- Regresiones visuales o errores de consola quedan detectables de forma determinista con `bun run test:e2e`.
