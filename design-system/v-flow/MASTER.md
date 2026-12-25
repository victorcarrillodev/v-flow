# V-Flow Design System — `MASTER.md`

> Fuente única de verdad visual y de experiencia UI/UX para **V-Flow** (`packages/ui`, `apps/web`, `apps/desktop` y coherencia semántica en `internal/tui`).
> Referencias canónicas: [tokens.json](tokens.json) · [tokens.css](tokens.css) · [constitution.md](../../constitution.md) · [architecture.md](../../architecture.md) · [Spec 002](../../specs/002-hardening-and-design-system/spec.md).

---

## 1. Dirección Estética: Obsidian Cockpit ("Engineering Mission Control")

- **Personalidad:** cockpit de ingeniería preciso, expresivo y sobrio, con profundidad de superficies, iconografía semántica consistente y jerarquía clara para velocidad de lectura y control determinista por teclado.
- **Densidad:** `8/10` (escala de espaciado compacta `4 / 8 / 12 / 16 / 20 / 24 / 32 px`).
- **Tema por defecto:** oscuro obsidiana (`#090C11` / `#10151D` / `#161D28` + pozos sunken `#070A0F`) con toggle inmediato a modo claro (`#F3F6FA` / `#FFFFFF` / `#F8FAFC`), persistido en `localStorage`.
- **Reglas estrictas (Do / Don't):**
  - ✅ Profundidad en 4 capas (`sunken` → `bg` → `surface` → `surface-elevated`) con bordes translúcidos y specular highlight superior sutil (`--vf-highlight-top`).
  - ✅ Rampas semánticas de 6 tokens por intención (`solid`, `fg`, `bg`, `border`, `on`, `glow`) para badges, `IconWell`, callouts y estados de nodos.
  - ✅ Iconografía SVG consistente (`lucide-react` + `VFlowBrandMark`), siempre acompañada de texto o `aria-label`, y `aria-hidden="true"` en iconos decorativos.
  - ❌ Cero glassmorphism pesado, cero gradientes decorativos estridentes, cero emojis como iconos.
  - ❌ Cero hexadecimales incrustados en componentes (`var(--vf-*)` obligatorio).

---

## 2. Arquitectura de Tokens de 3 Capas

```text
Primitive (--vf-p-*)  →  Semantic 6-part (--vf-*)  →  Component (--vf-c-* / .vf-*)
```

### Paleta Semántica y Contraste WCAG 2.2 AA (`≥ 4.5:1`)

| Intención | Uso | Dark (`solid` / `fg`) | Light (`solid` / `fg`) | Contraste mínimo |
| --- | --- | --- | --- | --- |
| `bg` / `surface` / `elevated` | Profundidad de lienzo y paneles | `#090c11` / `#10151d` / `#161d28` | `#f3f6fa` / `#ffffff` / `#f8fafc` | Base |
| `text` / `secondary` / `muted` | Jerarquía tipográfica | `#eef2f8` / `#b4c0d2` / `#8b9bb2` | `#0f172a` / `#334155` / `#52627a` | `≥ 5.7:1` |
| `accent` | CTA primario, foco, selección | `#38bdf8` / `#7dd3fc` | `#0369a1` / `#0369a1` | `≥ 5.9:1` |
| `running` | Ejecución activa | `#38bdf8` / `#7dd3fc` | `#0369a1` / `#0369a1` | `≥ 5.9:1` |
| `verifying` | Verificación y gobernanza | `#a78bfa` / `#c4b5fd` | `#6d28d9` / `#6d28d9` | `≥ 6.1:1` |
| `approval` | Gates humanos (`needs_approval`) | `#f59e0b` / `#fcd34d` | `#b45309` / `#92400e` | `≥ 5.02:1` |
| `succeeded` | Completado, confiable, healthy | `#10b981` / `#34d399` | `#047857` / `#047857` | `≥ 5.4:1` |
| `failed` | Error, `quarantined`, `rejected` | `#ef4444` / `#fca5a5` | `#b91c1c` / `#b91c1c` | `≥ 5.1:1` |
| `interrupted` | Interrumpido, bloqueado, pausado | `#fb923c` / `#fdba74` | `#c2410c` / `#9a3412` | `≥ 5.0:1` |

---

## 3. Sistema de Iconografía Semántica (`packages/ui/src/components/Icons.tsx`)

- **Marca:** `VFlowBrandMark` (chevron V vectorial + nodo de telemetría).
- **Contenedor:** `IconWell` (`xs | sm | md | lg`) con fondo tintado (`--vf-<tone>-bg`) y borde sutil (`--vf-<tone>-border`).
- **Estados:** `StatusBadge` combina color + icono SVG (`Activity`, `ShieldCheck`, `ShieldAlert`, `CheckCircle2`, `XCircle`, `AlertOctagon`, `PauseCircle`, `Ban`, `CircleDot`) para no depender nunca solo del color.
- **Workflows (10 nodos):** `Zap` (`trigger`), `Bot` (`agent`), `ListTodo` (`task`), `GitFork` (`condition`), `GitMerge` (`parallel_merge`), `Layers` (`capability_resolver`), `UserCheck` (`approval`), `BadgeCheck` (`verification`), `GitBranch` (`git_operation`), `Flag` (`end`).
- **Capabilities (7 categorías):** `Sparkles` (`skill`), `FolderCode` (`project_skill`), `Webhook` (`hook`), `Plug` (`mcp`), `Scale` (`rule`), `Wrench` (`tool`), `Puzzle` (`extension`).
- **Agentes:** `Sparkles` (`claude`), `Terminal` (`codex`), `Cpu` (`gemini`), `Code2` (`opencode`), `SquareTerminal` (`generic-cli`), `FlaskConical` (`mock`).

---

## 4. Tipografía 100 % Offline (Constitución P1)

| Rol | Familia | Tamaños y uso |
| --- | --- | --- |
| **UI / Navegación / Títulos** | `IBM Plex Sans` | `18px` `PageHeader` (`600`), `13.5px` cabecera de panel (`600`), `12.5px` cuerpo denso (`400/500`), `11–12px` botones/tablas/badges (`500`). |
| **Datos técnicos / Código** | `JetBrains Mono` (`.vf-mono`) | Comandos, rutas, ramas Git, hashes SHA-256, YAML/JSON, diffs y logs ANSI (`12px`, `line-height: 1.5`). |
| **Números alineados** | `.vf-tabular` (`font-variant-numeric: tabular-nums`) | Obligatorio en `StatCard`, contadores, `#seq`, costes, tokens, duraciones y números de línea de diffs. |

---

## 5. Layout App Shell Denso (`8/10`)

- **Topbar (`48px`):** `VFlowBrandMark`, selector global de proyecto activo (`.vf-select`), indicador de daemon/WS en vivo, contador de aprobaciones pendientes, botón `Ctrl+K` con `<Kbd>`, toggle de tema (`Sun`/`Moon`) e idioma (`Globe`).
- **Sidebar colapsable:** `232px` expandida, `60px` en modo rail de iconos con tooltips accesibles por debajo de `1120px` o por toggle manual persistido en `localStorage`, con indicador lateral activo de `3px` (`.vf-nav-item-active`).
- **Compatibilidad de ventanas:** diseño limpio y sin solapamientos en **`960×640`** (mínimo Tauri) y **`1360×860`**.

---

## 6. Accesibilidad (WCAG 2.2 AA) y Pruebas Visuales

- Anillos de foco visibles (`:focus-visible`), focus traps en `Dialog` / `CommandPalette` / `SlideDrawer`, `prefers-reduced-motion: reduce`, y 100 % de textos vía `packages/ui/src/i18n.ts` (`en`/`es`).
- Verificación continua mediante `bun run test:e2e` en oscuro y claro (`960×640` y `1360×860`).
