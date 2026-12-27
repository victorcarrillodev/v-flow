#!/usr/bin/env python3
"""Cross-agent Stop hook adapter for V-Flow task verification.

Translates the unified verification engine (scripts/hooks/verify_task.py) into
the exact Stop hook JSON/exit-code contract of each AI agent:
  - antigravity: stdin camelCase (terminationReason, continuationActive, conversationId)
                 stdout {"decision": "continue", "reason": "..."} or {"decision": "allow"} (exit 0)
  - claude:      stdin snake_case (stop_hook_active, session_id)
                 stdout {"decision": "block", "reason": "..."} (exit 2) or exit 0
  - gemini:      stdin JSON; stdout {"decision": "deny", "reason": "..."} or {} (exit 0)
"""

from __future__ import annotations

import argparse
import json
import subprocess
import sys
from pathlib import Path
from typing import Any


ROOT = Path(__file__).resolve().parents[2]
VERIFY_SCRIPT = ROOT / "scripts" / "hooks" / "verify_task.py"
RETRIES_PATH = ROOT / ".agents" / "state" / "hook-retries.json"
MAX_AUTO_RETRIES = 2


def read_stdin_json() -> dict[str, Any]:
    raw = sys.stdin.read().strip()
    if not raw:
        return {}
    try:
        data = json.loads(raw)
        return data if isinstance(data, dict) else {}
    except json.JSONDecodeError:
        return {}


def load_retries() -> dict[str, int]:
    if not RETRIES_PATH.exists():
        return {}
    try:
        data = json.loads(RETRIES_PATH.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except json.JSONDecodeError:
        return {}


def save_retries(retries: dict[str, int]) -> None:
    RETRIES_PATH.parent.mkdir(parents=True, exist_ok=True)
    # Keep state small (last 50 sessions)
    if len(retries) > 50:
        keys = list(retries.keys())[-50:]
        retries = {k: retries[k] for k in keys}
    RETRIES_PATH.write_text(json.dumps(retries, indent=2) + "\n", encoding="utf-8")


def run_verification() -> tuple[int, dict[str, Any]]:
    try:
        proc = subprocess.run(
            [sys.executable, str(VERIFY_SCRIPT), "--json"],
            cwd=str(ROOT),
            capture_output=True,
            text=True,
            timeout=240,
        )
    except subprocess.TimeoutExpired:
        return 1, {
            "status": "REJECTED",
            "errors": [{"check": "verify-task", "detail": "Verification timed out after 240s"}],
        }
    try:
        report = json.loads(proc.stdout)
    except json.JSONDecodeError:
        report = {
            "status": "REJECTED" if proc.returncode != 0 else "APPROVED",
            "errors": [{"check": "verify-task", "detail": (proc.stdout + proc.stderr).strip()[-1000:]}],
        }
    return proc.returncode, report


def format_rejection_reason(report: dict[str, Any], attempt: int) -> str:
    lines = [
        f"VERIFICATION REJECTED (auto-fix attempt {attempt}/{MAX_AUTO_RETRIES}).",
        "Fix all failing checks and re-run ./scripts/hooks/verify-task.sh before completing the task:",
    ]
    for err in report.get("errors", []):
        lines.append(f"- [{err.get('check', 'unknown')}]: {err.get('detail', '')}")
    return "\n".join(lines)[:2500]


def handle_antigravity(payload: dict[str, Any]) -> int:
    term_reason = payload.get("terminationReason", "NO_TOOL_CALL")
    if term_reason and term_reason != "NO_TOOL_CALL":
        print(json.dumps({"decision": "allow"}))
        return 0

    conv_id = str(payload.get("conversationId") or "default")
    continuation_active = bool(payload.get("continuationActive", False))
    retries = load_retries()

    if not continuation_active:
        retries[conv_id] = 0

    rc, report = run_verification()
    if rc == 0 and report.get("status") == "APPROVED":
        retries.pop(conv_id, None)
        save_retries(retries)
        print(json.dumps({"decision": "allow"}))
        return 0

    current_count = int(retries.get(conv_id, 0))
    if current_count >= MAX_AUTO_RETRIES:
        retries.pop(conv_id, None)
        save_retries(retries)
        print(json.dumps({"decision": "allow"}))
        return 0

    next_attempt = current_count + 1
    retries[conv_id] = next_attempt
    save_retries(retries)
    print(json.dumps({"decision": "continue", "reason": format_rejection_reason(report, next_attempt)}))
    return 0


def handle_claude(payload: dict[str, Any]) -> int:
    session_id = str(payload.get("session_id") or "default")
    stop_active = bool(payload.get("stop_hook_active", False))
    retries = load_retries()

    if not stop_active:
        retries[session_id] = 0

    rc, report = run_verification()
    if rc == 0 and report.get("status") == "APPROVED":
        retries.pop(session_id, None)
        save_retries(retries)
        print(json.dumps({"systemMessage": "Verification APPROVED: all active V-Flow checks passed."}))
        return 0

    current_count = int(retries.get(session_id, 0))
    if stop_active and current_count >= MAX_AUTO_RETRIES:
        retries.pop(session_id, None)
        save_retries(retries)
        return 0

    next_attempt = current_count + 1
    retries[session_id] = next_attempt
    save_retries(retries)
    print(json.dumps({"decision": "block", "reason": format_rejection_reason(report, next_attempt)}))
    return 2


def handle_gemini(payload: dict[str, Any]) -> int:
    session_id = str(payload.get("session_id") or payload.get("conversationId") or "gemini-default")
    retries = load_retries()

    rc, report = run_verification()
    if rc == 0 and report.get("status") == "APPROVED":
        retries.pop(session_id, None)
        save_retries(retries)
        print(json.dumps({}))
        return 0

    current_count = int(retries.get(session_id, 0))
    if current_count >= MAX_AUTO_RETRIES:
        retries.pop(session_id, None)
        save_retries(retries)
        print(json.dumps({}))
        return 0

    next_attempt = current_count + 1
    retries[session_id] = next_attempt
    save_retries(retries)
    print(json.dumps({"decision": "deny", "reason": format_rejection_reason(report, next_attempt)}))
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="Cross-agent Stop verification hook")
    parser.add_argument("--agent", choices=["antigravity", "claude", "gemini"], required=True)
    args = parser.parse_args()

    payload = read_stdin_json()
    if args.agent == "antigravity":
        return handle_antigravity(payload)
    if args.agent == "claude":
        return handle_claude(payload)
    return handle_gemini(payload)


if __name__ == "__main__":
    raise SystemExit(main())
