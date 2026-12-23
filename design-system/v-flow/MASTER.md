# V-Flow Design System — `MASTER.md`

> Fuente única de verdad visual y de experiencia UI/UX para **V-Flow** (`packages/ui`, `apps/web`, `apps/desktop` y coherencia semántica en `internal/tui`).
> Referencias canónicas: [tokens.json](tokens.json) · [tokens.css](tokens.css) · [constitution.md](../../constitution.md) · [architecture.md](../../architecture.md) · [Spec 002](../../specs/002-hardening-and-design-system/spec.md).

---

## 1. Dirección Estética: Linear / Raycast Precision Dark ("Engineering Mission Control")

- **Personalidad:** cockpit de ingeniería preciso, sobrio, legible durante horas, diseñado para velocidad de lectura y control determinista por teclado.
- **Densidad:** `8/10` (escala de espaciado compacta `4 / 8 / 12 / 16 / 20 / 24 / 32 px`).
- **Tema por defecto:** oscuro carbón neutro (`#0B0D10` / `#11151B` / `#181D25`) con toggle inmediato a modo claro (`#F6F8FA` / `#FFFFFF` / `#EEF2F6`), persistido en `localStorage`.
- **Reglas estrictas (Do / Don't):**
  - ✅ Bordes nítidos de `1px` y contraste claro entre fondo, panel y superficie elevada.
  - ✅ Iconografía SVG consistente (`lucide-react`), con `aria-hidden="true"` en iconos decorativos.
  - ✅ Estados semánticos únicos e inequívocos compartidos con `vflow tui`.
  - ❌ Cero glassmorphism pesado, cero gradientes decorativos, cero emojis como iconos.
  - ❌ Cero hexadecimales incrustados en componentes (`var(--vf-*)` obligatorio).

---

## 2. Arquitectura de Tokens de 3 Capas

```text
Primitive (--vf-p-*)  →  Semantic (--vf-*)  →  Component (--vf-c-*)
```

### Paleta Semántica y Contraste WCAG 2.2 AA (`≥ 4.5:1`)

| Token semántico | Uso | Dark | Light | Contraste mínimo |
| --- | --- | --- | --- | --- |
| `--vf-bg` | Lienzo principal | `#0b0d10` | `#f6f8fa` | Base |
| `--vf-surface` | Paneles, sidebar, topbar | `#11151b` | `#ffffff` | Base |
| `--vf-surface-elevated` | Inputs, tarjetas internas, hover | `#181d25` | `#eef2f6` | Base |
| `--vf-border` | Separadores de `1px` | `#262d38` | `#d0d7de` | Decorativo |
| `--vf-text` | Texto principal | `#e5e9f0` | `#0f172a` | `> 13:1` |
| `--vf-text-muted` | Metadatos, etiquetas secundarias | `#8b95a5` | `#475569` | `≥ 5.7:1` |
| `--vf-accent` / `--vf-on-accent` | CTA primario, foco, selección | `#38bdf8` / `#0b0d10` | `#0369a1` / `#ffffff` | `> 5.8:1` |
| `--vf-running` | Ejecución activa | `#38bdf8` | `#0369a1` | `≥ 5.8:1` |
| `--vf-verifying` | Verificación en curso | `#a78bfa` | `#6d28d9` | `≥ 6.1:1` |
| `--vf-approval` / `--vf-on-approval` | Gates humanos (`needs_approval`) | `#f59e0b` / `#0b0d10` | `#b45309` / `#ffffff` | `≥ 5.02:1` (corrige el `3.92:1` previo) |
| `--vf-succeeded` | Completado y verificado / trusted | `#10b981` | `#047857` | `≥ 5.4:1` |
| `--vf-failed` | Error / `quarantined` / `rejected` | `#ef4444` | `#b91c1c` | `≥ 5.1:1` |
| `--vf-interrupted` | Interrumpido / bloqueado / pausado | `#fb923c` | `#c2410c` | `≥ 5.0:1` |

---

## 3. Tipografía 100 % Offline (Constitución P1)

Prohibido cargar fuentes desde CDNs o Google Fonts. Ambas familias se empaquetan localmente (WOFF2 / `@fontsource`):

| Rol | Familia | Tamaños y uso |
| --- | --- | --- |
| **UI / Navegación / Títulos** | `IBM Plex Sans` | `18px` título de vista (`600`), `14px` cabecera de panel (`600`), `13px` cuerpo denso (`400/500`), `12px` botones/tablas/badges (`500`). |
| **Datos técnicos / Código** | `JetBrains Mono` (`.vf-mono`) | Comandos, rutas, ramas Git, hashes SHA-256, YAML/JSON, diffs y logs ANSI (`12px`, `line-height: 1.5`). |
| **Números alineados** | `.vf-tabular` (`font-variant-numeric: tabular-nums`) | Obligatorio en KPIs, contadores, `#seq`, costes, tokens, duraciones y números de línea de diffs. |

---

## 4. Arquitectura de Componentes (`packages/ui`)

- **Requisito Tailwind v4 obligatorio:** `apps/web/src/index.css` debe incluir `@source "../../../packages/ui/src";` para compilar el 100 % de las utilidades usadas por `packages/ui`.
- **Primitivos accesibles (`shadcn/ui` sobre Radix UI):** `Dialog`, `Sheet/Drawer`, `Command` (`Ctrl+K`), `Popover`, `Tabs`, `Select`, `Tooltip`, `Toast`, `DropdownMenu`.
- **Matriz mínima de estados para todo componente interactivo:**

| Componente | Default | Hover | Active | Focus-Visible | Disabled | Loading |
| --- | --- | --- | --- | --- | --- | --- |
| `ActionButton` | Token de variante | `brightness`/superficie `surface-hover` (`120ms`) | Escala/tono sutil | Anillo `2px solid var(--vf-focus-ring)` | `opacity-50`, `cursor-not-allowed` | Spinner + `aria-busy="true"` |
| `Input` / `Textarea` / `Select` | `surface-elevated` + `border` | `border-strong` | — | Anillo `2px solid var(--vf-focus-ring)` (prohibido `outline-none` sin reemplazo) | `opacity-60` | — |
| `StatusBadge` | Tono semántico + punto | — | — | — | — | Pulso sutil solo en `running` (respeta `prefers-reduced-motion`) |
| `Dialog` / `CommandPalette` | Overlay + foco inicial | Resalte de opción | — | Focus trap + `Escape` cierra + retorno de foco al disparador | — | Skeleton o estado vacío claro |

---

## 5. Layout App Shell Denso (`8/10`)

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ Topbar (44px): [≡] [V-Flow] [Proyecto Activo ▾]   [● Conectado] [2 ⚠] [Ctrl+K] │
├──────────────┬──────────────────────────────────────────────────────────┤
│ Sidebar      │ Banner global (solo si daemon offline/401 o aprobaciones)│
│ 220px        ├──────────────────────────────────────────────────────────┤
│ (o 56px rail │                                                          │
│  < 1120px)   │ Área principal de la vista (scroll independiente)        │
│              │                                                          │
└──────────────┴──────────────────────────────────────────────────────────┘
```

- **Topbar (`44px`):** selector global de proyecto activo, estado legible del daemon/WS (*Conectado / Reconectando / Sin conexión* con botón *Reintentar*), contador de aprobaciones pendientes (abre Drawer o `Overview`) y botón `Ctrl+K`.
- **Sidebar colapsable:** `220px` expandida, `56px` en modo rail de iconos (con tooltips accesibles) por debajo de `1120px` o por toggle manual persistido en `localStorage`.
- **Compatibilidad de ventanas:** diseño limpio y sin solapamientos en **`960×640`** (tamaño mínimo Tauri) y **`1360×860`**, además de responsive básico en `vflow web`.

---

## 6. Estándar de Feedback, Errores y Aprobaciones

1. **Banner global de conexión:** aparece si el bootstrap de daemon falla, si `/api/v1/health` no responde o si llega `401`, ofreciendo botón **Reintentar**.
2. **Toasts + errores inline enfocables:** toda mutación muestra feedback de éxito o error. Prohibido tragar errores en `useQuery` o `useMutation`. Los formularios muestran resumen de error `role="alert"` enfocable.
3. **Skeletons estables:** toda carga inicial usa esqueletos del tamaño aproximado del contenido (`aria-busy="true"`), nunca flashes a `"No hay registros aún"`.
4. **Empty states accionables:** explican por qué no hay datos e incluyen CTA directo (ej. *Registrar primer proyecto*, *Detectar agentes*, *Escanear capacidades*).
5. **Drawer / Modal dedicado de Aprobaciones:** muestra `gate_type`, `risk_level`, motivo, payload estructurado (archivos sucios, diff SHA-256, detalle de crash), selector `chosen_option` (cuando aplique) y nota auditable obligatoria para rechazos.

---

## 7. Directrices Específicas de las 2 Vistas Insignia

- **Workflows Designer (`Workflows`):**
  - `<ReactFlow colorMode={theme}>` sincronizado con tema oscuro/claro.
  - Paleta compacta de 10 nodos con **drag-and-drop real** (y clic accesible).
  - Selector/lista de workflows guardados del proyecto activo.
  - Edición de condiciones en aristas, badge de estado en vivo sobre cada nodo durante ejecuciones, IDs únicos seguros (sin colisiones tras borrado) y panel YAML bidireccional que detecta cambios sin guardar.
- **Tasks & Execution Monitor (`Tasks`):**
  - Acciones operativas completas: **Crear tarea**, **Plan with Agent**, **Verify**, **Integrate** (selector `merge` / `cherry_pick` / `patch` / `pr_branch` + approval gate) y **Cancel**.
  - **Timeline estructurado filtrable** (tipo de evento, búsqueda, timestamps, payload expandible).
  - **Consola ANSI real en orden cronológico** (renderizado seguro de colores SGR y manejo correcto de secuencias CSI no-SGR).
  - **Diff Viewer enriquecido:** números de línea, árbol de archivos navegable, modo side-by-side alineado, syntax highlighting y distinción real entre cabeceras (`+++`/`---`) y cambios (`+`/`-`).

---

## 8. Accesibilidad (WCAG 2.2 AA) e Internacionalización (`es`/`en`)

- 100 % de textos visibles vía claves tipadas en `packages/ui/src/i18n.ts` (`en` / `es`), incluyendo etiquetas de estado, tablas, placeholders, errores, tooltips y modales.
- Actualizar `<html lang="...">` al cambiar idioma y persistir `theme`, `locale`, `selectedProjectId` y `sidebarCollapsed` en `localStorage`.
- `aria-current="page"` en navegación activa, `aria-label` / `<label>` en todos los inputs, `aria-live="polite"` en banners/toasts y enlace *Skip to main content*.
- Respeto estricto a `prefers-reduced-motion: reduce`.

---

## 9. Checklist de Aceptación Visual (Playwright)

- [ ] Capturas revisadas en **oscuro y claro** para las 7 vistas + `CommandPalette` + Drawer de Aprobaciones.
- [ ] Verificado sin overflow ni apilamientos rotos en **`960×640`** y **`1360×860`**.
- [ ] Cero errores `console.error`, cero `404` (incluido `/favicon.ico`) y cero warnings de WebSocket al cargar.
- [ ] `Escape` cierra `CommandPalette` y modales; navegación con `Tab` muestra anillos `focus-visible`.
- [ ] Contraste `≥ 4.5:1` verificado en ambos temas (incluido botón ámbar claro).
