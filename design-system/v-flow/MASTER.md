# V-Flow Design System — `MASTER.md`

> Fuente única de verdad visual y de experiencia UI/UX para **V-Flow** (`packages/ui`, `apps/web`, `apps/desktop` y coherencia semántica en `internal/tui`).
> Referencias canónicas: [tokens.json](tokens.json) · [tokens.css](tokens.css) · [constitution.md](../../constitution.md) · [architecture.md](../../architecture.md) · [Spec 002](../../specs/002-hardening-and-design-system/spec.md).

---

## 1. Dirección Estética: Obsidian Cockpit ("Engineering Mission Control")

- **Personalidad:** cockpit de ingeniería preciso, expresivo y sobrio, con profundidad de superficies, iconografía semántica consistente y jerarquía clara para velocidad de lectura y control determinista por teclado.
- **Densidad:** `8/10` (escala de espaciado compacta `4 / 8 / 12 / 16 / 20 / 24 / 32 px`).
- **Tema por defecto:** oscuro obsidiana (`#05070B` lienzo / `#0B0F16` sunken / `#111722` surface / `#18202F` elevated) con toggle inmediato a modo claro (`#E9EEF5` lienzo / `#F1F5F9` sunken / `#FFFFFF` surface / `#F8FAFC` elevated), persistido en `localStorage`.
- **Reglas estrictas (Do / Don't):**
  - ✅ Profundidad en 5 capas (`bg` más oscuro que `sunken` → `surface` → `surface-elevated` → `surface-hover`) con bordes translúcidos y specular highlight superior sutil (`--vf-highlight-top`).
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
| `bg` / `sunken` / `surface` / `elevated` | Profundidad de lienzo y paneles | `#05070b` / `#0b0f16` / `#111722` / `#18202f` | `#e9eef5` / `#f1f5f9` / `#ffffff` / `#f8fafc` | Base |
| `text` / `secondary` / `muted` / `subtle` | Jerarquía tipográfica (4 niveles) | `#f4f7fb` / `#c5d1e2` / `#94a6be` / `#72859e` | `#0b1220` / `#334155` / `#4f6078` / `#64748b` | `≥ 4.6:1` (`subtle` ≥ `4.6:1`) |
| `accent` | CTA primario, foco, selección (azul cobalto) | `#60a5fa` / `#93c5fd` | `#2563eb` / `#1d4ed8` | `≥ 5.2:1` |
| `running` | Ejecución activa (magenta / rosa) | `#f472b6` / `#f9a8d4` | `#be185d` / `#be185d` | `≥ 6.1:1` |
| `verifying` | Verificación y gobernanza | `#a78bfa` / `#c4b5fd` | `#6d28d9` / `#6d28d9` | `≥ 6.1:1` |
| `approval` | Gates humanos (`needs_approval`, ámbar dorado suave) | `#e5a93c` / `#f3c978` | `#b45309` / `#92400e` | `≥ 5.0:1` |
| `succeeded` | Completado, confiable, healthy | `#10b981` / `#34d399` | `#047857` / `#047857` | `≥ 5.4:1` |
| `failed` | Error, `quarantined`, `rejected` | `#ef4444` / `#fca5a5` | `#b91c1c` / `#b91c1c` | `≥ 5.1:1` |
| `interrupted` | Interrumpido, bloqueado, pausado (cobre apagado) | `#c28466` / `#dba88f` | `#8c4f35` / `#733f29` | `≥ 5.2:1` |

---

## 3. Sistema de Iconografía Semántica (`packages/ui/src/components/Icons.tsx`)

- **Marca:** `VFlowBrandMark` (chevron V vectorial + nodo de telemetría).
- **Contenedor:** `IconWell` (`xs | sm | md | lg`) con fondo tintado (`--vf-<tone>-bg`) y borde sutil (`--vf-<tone>-border`).
- **Estados:** `StatusBadge` combina color + icono SVG (`Activity`, `ShieldCheck`, `ShieldAlert`, `CheckCircle2`, `XCircle`, `AlertOctagon`, `PauseCircle`, `Ban`, `CircleDot`) para no depender nunca solo del color.
- **Workflows (10 nodos):** `Zap` (`trigger`), `Bot` (`agent`), `ListTodo` (`task`), `GitFork` (`condition`), `GitMerge` (`parallel_merge`), `Layers` (`capability_resolver`), `UserCheck` (`approval`), `BadgeCheck` (`verification`), `GitBranch` (`git_operation`), `Flag` (`end`).
- **Capabilities (7 categorías):** `Sparkles` (`skill`), `FolderCode` (`project_skill`), `Webhook` (`hook`), `Plug` (`mcp`), `Scale` (`rule`), `Wrench` (`tool`), `Puzzle` (`extension`).
- **Agentes (`ProviderMarks.tsx` + fallback):** `ClaudeMark` (`claude`), `CodexMark` (`codex`), `GeminiMark` (`gemini`), `OpenCodeMark` (`opencode`), `AntigravityMark` (`antigravity`), `AiderMark` (`aider`), `CursorMark` (`cursor`), `CopilotMark` (`copilot`), `QwenMark` (`qwen`), `SquareTerminal` (`generic-cli`), `FlaskConical` (`mock`).

---

## 4. Tipografía 100 % Offline (Constitución P1)

| Rol | Familia / Clase | Tamaños y uso |
| --- | --- | --- |
| **UI / Navegación / Títulos** | `IBM Plex Sans` (`.vf-type-*`) | Base `16px`: `36px` `.vf-type-display` (`700`), `28px` `.vf-type-page-title` (`700`), `20px` `.vf-type-section-title` (`700`), `17px` `.vf-type-card-title` (`700`), `15px` `.vf-type-subtitle` (`700`), `16px` `.vf-type-body` (`400`), `15px` `.vf-type-body-alt` (`400`), `14px` `.vf-type-label` / `.vf-type-caption`, `12px` `.vf-type-micro`. |
| **Datos técnicos / Código** | `JetBrains Mono` (`.vf-type-code` / `.vf-mono`) | Comandos, rutas, ramas Git, hashes SHA-256, YAML/JSON, diffs y logs ANSI (`14px`, `line-height: 1.5`). |
| **Números alineados** | `.vf-tabular` (`font-variant-numeric: tabular-nums`) | Obligatorio en `StatCard`, contadores, `#seq`, costes, tokens, duraciones y números de línea de diffs. |

---

## 5. Layout App Shell Denso (`8/10`)

- **Topbar (`54px`):** `VFlowBrandMark`, selector global de proyecto activo (`.vf-select`), indicador de daemon/WS en vivo, contador de aprobaciones pendientes, botón `Ctrl+K` con `<Kbd>`, toggle de tema (`Sun`/`Moon`) e idioma (`Globe`).
- **Sidebar colapsable:** `248px` expandida, `60px` en modo rail de iconos con tooltips accesibles por debajo de `1120px` o por toggle manual persistido en `localStorage`, con indicador lateral activo de `3px` (`.vf-nav-item-active`).
- **Compatibilidad de ventanas:** diseño limpio y sin solapamientos en **`960×640`** (mínimo Tauri) y **`1360×860`**.

---

## 6. Accesibilidad (WCAG 2.2 AA) y Pruebas Visuales

- Anillos de foco visibles (`:focus-visible`), focus traps en `Dialog` / `CommandPalette` / `SlideDrawer`, `prefers-reduced-motion: reduce`, y 100 % de textos vía `packages/ui/src/i18n.ts` (`en`/`es`).
- Verificación continua mediante `bun run test:e2e` en oscuro y claro (`960×640` y `1360×860`).
