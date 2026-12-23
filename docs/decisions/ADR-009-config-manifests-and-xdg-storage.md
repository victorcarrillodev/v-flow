# ADR-009: Formato de Manifiestos (YAML + Markdown Frontmatter) y Almacenamiento XDG

- **Estado:** Aceptado
- **Fecha:** 2026-12-23
- **Resuelve:** ADR pendiente #3 de la v1.0.

## Contexto

V-Flow requiere formatos legibles por humanos, versionables en Git y validables por máquina para configuración de proyecto, políticas, workflows, skills y rules, además de una ubicación limpia para configuración y datos locales en Linux.

## Decisión

1. **Configuración de proyecto (versionada en `<repo>/.vflow/`):**
   - `config.yaml`: stack, comandos de verificación, defaults de concurrencia y preferencias del proyecto.
   - `policy.yaml`: reglas de seguridad, allowlists de comandos/tools MCP y modo de autonomía.
   - `workflows/*.yaml`: definiciones declarativas de workflows validadas contra JSON Schema versionado (`schema_version`).
   - `skills/<name>/SKILL.md` y `rules/*.md`: **Markdown con frontmatter YAML**, compatible con el formato abierto de Agent Skills.
2. **Almacenamiento global siguiendo estándar XDG en Linux** (con abstracción OS para macOS/Windows futuros):
   - Configuración: `$XDG_CONFIG_HOME/vflow` (default `~/.config/vflow`).
   - Datos y estado (SQLite, artefactos, worktrees): `$XDG_DATA_HOME/vflow` (default `~/.local/share/vflow`).
3. Todo manifiesto interno lleva campo obligatorio `schema_version` para permitir migraciones versionadas predecibles.

## Consecuencias

- **Positivas:** Integración natural con el ecosistema Agent Skills y Git, edición cómoda por humanos y agentes, validación estricta mediante JSON Schema y limpieza del directorio `$HOME` del usuario.
- **Compromisos:** Los parsers YAML deben validar estrictamente contra JSON Schema para evitar ambigüedades típicas de YAML (tipos implícitos o claves desconocidas).
