#!/usr/bin/env python3
"""Synchronize canonical MCP definitions across AI agent configuration files.

Single source of truth: .agents/mcp/servers.canonical.json
Generated/verified workspace targets:
  - .mcp.json                 (Claude Code & standard MCP clients)
  - opencode.json             (OpenCode v2)
  - .codex/config.toml        (OpenAI Codex CLI)
  - .gemini/settings.json     (Gemini CLI)

Optional machine-local target (--update-global-agy):
  - ~/.gemini/config/mcp_config.json (Antigravity global MCP registry)
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any


ROOT = Path(__file__).resolve().parents[2]
CANONICAL_PATH = ROOT / ".agents" / "mcp" / "servers.canonical.json"


def load_canonical() -> dict[str, Any]:
    if not CANONICAL_PATH.exists():
        raise FileNotFoundError(f"Canonical MCP config not found: {CANONICAL_PATH}")
    return json.loads(CANONICAL_PATH.read_text(encoding="utf-8"))


def build_claude_mcp_json(servers: dict[str, Any]) -> str:
    mcp_servers: dict[str, Any] = {}
    for name, cfg in servers.items():
        if cfg["transport"] == "stdio":
            entry: dict[str, Any] = {
                "type": "stdio",
                "command": cfg["command"],
                "args": cfg.get("args", []),
            }
            if cfg.get("env"):
                entry["env"] = cfg["env"]
            mcp_servers[name] = entry
        elif cfg["transport"] == "http":
            mcp_servers[name] = {
                "type": "http",
                "url": cfg["url"],
            }
        else:
            raise ValueError(f"Unsupported transport for {name}: {cfg['transport']}")
    return json.dumps({"mcpServers": mcp_servers}, indent=2) + "\n"


def build_opencode_json(servers: dict[str, Any]) -> str:
    oc_servers: dict[str, Any] = {}
    for name, cfg in servers.items():
        if cfg["transport"] == "stdio":
            entry: dict[str, Any] = {
                "type": "local",
                "command": [cfg["command"], *cfg.get("args", [])],
                "disabled": False,
            }
            if cfg.get("env"):
                entry["environment"] = cfg["env"]
            oc_servers[name] = entry
        elif cfg["transport"] == "http":
            oc_servers[name] = {
                "type": "remote",
                "url": cfg["url"],
                "disabled": False,
            }
        else:
            raise ValueError(f"Unsupported transport for {name}: {cfg['transport']}")

    payload = {
        "$schema": "https://opencode.ai/config.json",
        "mcp": {
            "servers": oc_servers,
        },
        "skills": {
            "paths": [".agents/skills"],
        },
        "plugins": [
            "./.opencode/plugins/vflow-verify-hook.ts",
        ],
    }
    return json.dumps(payload, indent=2) + "\n"


def toml_escape(value: str) -> str:
    escaped = value.replace("\\", "\\\\").replace('"', '\\"')
    return f'"{escaped}"'


def build_codex_toml(servers: dict[str, Any]) -> str:
    lines = [
        "# Generated from .agents/mcp/servers.canonical.json via scripts/agents/sync-configs.py",
        "# Do not store plaintext secrets here; use environment variable names.",
        "",
    ]
    for name, cfg in servers.items():
        lines.append(f"[mcp_servers.{name}]")
        if cfg["transport"] == "stdio":
            lines.append(f"command = {toml_escape(cfg['command'])}")
            args = ", ".join(toml_escape(a) for a in cfg.get("args", []))
            lines.append(f"args = [{args}]")
            lines.append("enabled = true")
            if cfg.get("env"):
                lines.append("")
                lines.append(f"[mcp_servers.{name}.env]")
                for env_k, env_v in cfg["env"].items():
                    lines.append(f"{env_k} = {toml_escape(str(env_v))}")
        elif cfg["transport"] == "http":
            lines.append(f"url = {toml_escape(cfg['url'])}")
            lines.append("enabled = true")
        else:
            raise ValueError(f"Unsupported transport for {name}: {cfg['transport']}")
        lines.append("")
    return "\n".join(lines)


def build_gemini_settings_json(servers: dict[str, Any]) -> str:
    mcp_servers: dict[str, Any] = {}
    for name, cfg in servers.items():
        if cfg["transport"] == "stdio":
            entry: dict[str, Any] = {
                "command": cfg["command"],
                "args": cfg.get("args", []),
            }
            if cfg.get("env"):
                entry["env"] = cfg["env"]
            mcp_servers[name] = entry
        elif cfg["transport"] == "http":
            mcp_servers[name] = {
                "httpUrl": cfg["url"],
            }
        else:
            raise ValueError(f"Unsupported transport for {name}: {cfg['transport']}")

    payload = {
        "mcpServers": mcp_servers,
        "hooks": {
            "AfterAgent": [
                {
                    "matcher": "*",
                    "hooks": [
                        {
                            "name": "vflow-task-verifier",
                            "type": "command",
                            "command": "python3 scripts/hooks/agent-stop-hook.py --agent gemini",
                            "timeout": 120000,
                        }
                    ],
                }
            ]
        },
    }
    return json.dumps(payload, indent=2) + "\n"


def update_global_antigravity(servers: dict[str, Any], dry_run: bool = False) -> list[str]:
    global_path = Path.home() / ".gemini" / "config" / "mcp_config.json"
    existing: dict[str, Any] = {"mcpServers": {}}
    if global_path.exists():
        existing = json.loads(global_path.read_text(encoding="utf-8"))
        if "mcpServers" not in existing or not isinstance(existing["mcpServers"], dict):
            existing["mcpServers"] = {}

    added_or_updated: list[str] = []
    for name, cfg in servers.items():
        if cfg["transport"] == "stdio":
            desired: dict[str, Any] = {
                "command": cfg["command"],
                "args": cfg.get("args", []),
            }
            if cfg.get("env"):
                desired["env"] = cfg["env"]
        elif cfg["transport"] == "http":
            desired = {"url": cfg["url"]}
        else:
            raise ValueError(f"Unsupported transport for {name}: {cfg['transport']}")

        if existing["mcpServers"].get(name) != desired:
            existing["mcpServers"][name] = desired
            added_or_updated.append(name)

    if added_or_updated and not dry_run:
        global_path.parent.mkdir(parents=True, exist_ok=True)
        global_path.write_text(json.dumps(existing, indent=2) + "\n", encoding="utf-8")

    return added_or_updated


def main() -> int:
    parser = argparse.ArgumentParser(description="Sync canonical MCP configs for all agents")
    parser.add_argument(
        "--check",
        action="store_true",
        help="Verify generated workspace files match canonical manifest without writing",
    )
    parser.add_argument(
        "--update-global-agy",
        action="store_true",
        help="Also merge canonical servers into ~/.gemini/config/mcp_config.json",
    )
    args = parser.parse_args()

    canonical = load_canonical()
    servers = canonical.get("servers", {})
    if not isinstance(servers, dict) or not servers:
        print("ERROR: canonical manifest has no 'servers' mapping", file=sys.stderr)
        return 1

    targets: dict[Path, str] = {
        ROOT / ".mcp.json": build_claude_mcp_json(servers),
        ROOT / "opencode.json": build_opencode_json(servers),
        ROOT / ".codex" / "config.toml": build_codex_toml(servers),
        ROOT / ".gemini" / "settings.json": build_gemini_settings_json(servers),
    }

    drifted: list[str] = []
    for target_path, expected in targets.items():
        current = target_path.read_text(encoding="utf-8") if target_path.exists() else None
        if current != expected:
            rel = target_path.relative_to(ROOT)
            if args.check:
                drifted.append(str(rel))
            else:
                target_path.parent.mkdir(parents=True, exist_ok=True)
                target_path.write_text(expected, encoding="utf-8")
                print(f"WROTE {rel}")

    if args.check:
        if drifted:
            print(
                "MCP config drift detected. Run 'python3 scripts/agents/sync-configs.py' to sync:\n  - "
                + "\n  - ".join(drifted),
                file=sys.stderr,
            )
            return 1
        print("OK: all cross-agent MCP configurations are in sync.")
        return 0

    if args.update_global_agy:
        updated = update_global_antigravity(servers)
        if updated:
            print(f"UPDATED ~/.gemini/config/mcp_config.json ({', '.join(updated)})")
        else:
            print("OK: ~/.gemini/config/mcp_config.json already up to date.")

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
