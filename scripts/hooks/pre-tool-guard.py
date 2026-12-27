#!/usr/bin/env python3
"""PreToolUse safety guardrail enforcing V-Flow Constitution Section 7.

Blocks:
  1. Destructive Git operations (git push --force / -f, git reset --hard)
  2. Destructive filesystem wipes (rm -rf /, rm -rf .git)
  3. Direct edits to already-committed SQL migrations under migrations/
"""

from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
from pathlib import Path
from typing import Any


ROOT = Path(__file__).resolve().parents[2]

DANGEROUS_CMD_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    (
        "Force push is forbidden by Constitution E6 / AGENTS.md Section 7",
        re.compile(r"\bgit\s+push\b[^\n]*(?:\s--force(?:-with-lease)?\b|\s-f\b)"),
    ),
    (
        "Destructive git reset --hard is blocked by safety guardrail",
        re.compile(r"\bgit\s+reset\s+--hard\b"),
    ),
    (
        "Destructive rm -rf on root or .git is blocked",
        re.compile(r"\brm\s+(?:-[^\n]*(?:r[^\n]*f|f[^\n]*r)|(?:--recursive|--force)\s+(?:--force|--recursive))[^\n]*\s+(?:/\s*$|/\.|\./\.git\b|\.git\b)"),
    ),
]


def read_stdin_json() -> dict[str, Any]:
    raw = sys.stdin.read().strip()
    if not raw:
        return {}
    try:
        data = json.loads(raw)
        return data if isinstance(data, dict) else {}
    except json.JSONDecodeError:
        return {}


def is_committed_migration(target_path: str) -> bool:
    if not target_path or not (ROOT / ".git").exists():
        return False
    p = Path(target_path)
    try:
        resolved = p.resolve() if p.is_absolute() else (ROOT / p).resolve()
        rel = resolved.relative_to(ROOT.resolve())
    except ValueError:
        return False
    if not rel.parts or rel.parts[0] != "migrations" or rel.suffix != ".sql":
        return False
    proc = subprocess.run(
        ["git", "ls-files", "--error-unmatch", str(rel)],
        cwd=str(ROOT),
        capture_output=True,
        text=True,
    )
    return proc.returncode == 0


def extract_tool_info(agent: str, payload: dict[str, Any]) -> tuple[str, dict[str, Any]]:
    if agent == "antigravity":
        tc = payload.get("toolCall", {})
        if isinstance(tc, dict):
            return str(tc.get("name", "")), tc.get("args", {}) if isinstance(tc.get("args"), dict) else {}
        return "", {}
    # Claude Code format
    tool_name = str(payload.get("tool_name", ""))
    tool_input = payload.get("tool_input", {})
    return tool_name, tool_input if isinstance(tool_input, dict) else {}


def evaluate(agent: str, payload: dict[str, Any]) -> str | None:
    tool_name, args = extract_tool_info(agent, payload)
    lower_name = tool_name.lower()

    if lower_name in {"run_command", "bash"}:
        cmd = str(args.get("CommandLine") or args.get("command") or "")
        for reason, pattern in DANGEROUS_CMD_PATTERNS:
            if pattern.search(cmd):
                return reason

    if lower_name in {
        "edit_file",
        "write_file",
        "edit",
        "write",
        "multiedit",
        "replace_file_content",
        "multi_replace_file_content",
        "write_to_file",
    }:
        path = str(args.get("Path") or args.get("file_path") or args.get("path") or "")
        if is_committed_migration(path):
            return f"Constitution E4 violation: cannot modify committed migration '{path}'. Create a new migration instead."

    return None


def main() -> int:
    parser = argparse.ArgumentParser(description="PreToolUse constitutional safety guard")
    parser.add_argument("--agent", choices=["antigravity", "claude"], required=True)
    args = parser.parse_args()

    payload = read_stdin_json()
    deny_reason = evaluate(args.agent, payload)

    if args.agent == "antigravity":
        if deny_reason:
            print(json.dumps({"decision": "deny", "reason": deny_reason}))
        else:
            print(json.dumps({"decision": "allow"}))
        return 0

    # Claude Code
    if deny_reason:
        print(json.dumps({"decision": "block", "reason": deny_reason}))
        return 2
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
