# ADR-008: Seguridad por Diseño — Cuarentena, Secretos (`env://` + `libsecret`), Aislamiento y Core Offline

- **Estado:** Aceptado
- **Fecha:** 2026-12-23
- **Resuelve:** ADRs pendientes #4, #5 y #6 de la v1.0 y ADR-008 del Anexo v1.1.

## Contexto

V-Flow descubre archivos externos (skills, hooks, MCP, rules, extensions), lanza procesos en repositorios locales y puede conectar herramientas externas. La seguridad debe estar integrada en el diseño inicial.

## Decisión

1. **Capability Hub con Cuarentena Obligatoria:** Todo recurso descubierto en los 5 ecosistemas soportados (estándares abiertos/`.vflow/`, Claude Code, OpenCode, Codex CLI, Gemini/Antigravity) se registra con `origin`, `scope` y hash SHA-256. Cualquier recurso nuevo o modificado pasa a `quarantined` hasta aprobación explícita.
2. **Precedencia de 5 capas:** Denegaciones de seguridad > Políticas obligatorias del proyecto > Permisos explícitos de tarea/sesión > Compatibilidad del agente > Defaults globales.
3. **Aprobaciones obligatorias en modo Supervisado (default):**
   - Integrar cambios al repositorio base (`merge`, `cherry-pick`, patch).
   - Activar/confiar una capability nueva o modificada en cuarentena.
   - Habilitar/invocar tools MCP con permisos de escritura, red externa o acceso a datos sensibles.
   - Cambiar de agente/proveedor de respaldo (fallback).
   - Resolver un árbol de trabajo Git sucio antes de crear un worktree.
4. **Secretos:** Puerto `SecretStore` con soporte para referencias `env://VAR` y keychain del SO (**`libsecret`** en Linux, con fallback explícito a env vars si no hay keyring activo). Prohibido almacenar secretos en plano en SQLite, YAML, JSON o logs; redactor automático en el bus de eventos y logs.
5. **Aislamiento:** Puerto `ExecutionSandbox` implementado en el MVP mediante **Git worktrees + restricción de `cwd` + env filtrado + timeouts + políticas**, preparado para enchufar **`bwrap` (bubblewrap)** o **Docker** en la fase de hardening sin cambiar el dominio.
6. **Operación Offline:** Core y UIs **100 % offline** y con **cero telemetría**. Solo adaptadores/MCP que declaren `network_required: true` pueden usar red externa bajo configuración explícita.

## Consecuencias

- **Positivas:** Superficie de ataque controlada desde el MVP, defensa explícita contra prompt injection y skills/hooks maliciosos, y evolución limpia hacia sandboxing de sistema operativo.
- **Compromisos:** Mayor fricción controlada en la primera activación de recursos descubiertos (cuarentena), que es un requisito deliberado de seguridad.
