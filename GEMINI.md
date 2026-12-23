# V-Flow Agent Instructions (Gemini / Antigravity Pointer)

> **Single Source of Truth:** Read and strictly follow [AGENTS.md](./AGENTS.md) and [constitution.md](./constitution.md) before planning, editing files, or running commands in this repository.

- **MCP Servers:** Synchronized from `.agents/mcp/servers.canonical.json` into `.gemini/settings.json` and `~/.gemini/config/mcp_config.json`.
- **Skills:** Discovered natively from `.agents/skills/` (see `.agents/skills/MANIFEST.json`). Follow the workflow and skill precedence matrix in `AGENTS.md` Sections 8 and 9.
- **Verification Gate:** Configured in `.agents/hooks.json` (Antigravity) and `.gemini/settings.json` (Gemini CLI). Run `./scripts/hooks/verify-task.sh --force` to trigger a full verification report manually.
