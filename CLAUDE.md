# V-Flow Agent Instructions (Claude Code Pointer)

> **Single Source of Truth:** Read and strictly follow [AGENTS.md](./AGENTS.md) and [constitution.md](./constitution.md) before planning, editing files, or running commands in this repository.

- **MCP Servers:** Configured in `.mcp.json` (generated from `.agents/mcp/servers.canonical.json`).
- **Skills:** Available in `.claude/skills/` (symlinked to `.agents/skills/`). Follow the workflow and skill precedence matrix in `AGENTS.md` Sections 8 and 9.
- **Verification Gate:** Configured in `.claude/settings.json` (`Stop` + `PreToolUse`). You can also invoke `./scripts/hooks/verify-task.sh --force` directly at any time.
