#!/usr/bin/env python3
"""Deterministic task verification engine for V-Flow (cross-agent).

Runs adaptive quality, config, security, and test checks based on the current
repository stack and writes a structured verdict (APPROVED / REJECTED) to
.agents/state/last-verification.json.

Exit codes:
  0 -> APPROVED (all active checks passed)
  1 -> REJECTED (one or more active checks failed)
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import shutil
import subprocess
import sys
import time
import tomllib
from dataclasses import asdict, dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


ROOT = Path(__file__).resolve().parents[2]
STATE_DIR = ROOT / ".agents" / "state"
REPORT_PATH = STATE_DIR / "last-verification.json"

IGNORED_DIRS = {
    ".git",
    "node_modules",
    "target",
    "dist",
    "bin",
    ".vite",
    ".turbo",
    "__pycache__",
}

SECRET_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("openai-key", re.compile(r"\bsk-(?:proj-)?[A-Za-z0-9_-]{24,}\b")),
    ("github-pat", re.compile(r"\b(?:ghp_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{30,})\b")),
    ("google-api-key", re.compile(r"\bAIzaSy[A-Za-z0-9_-]{33}\b")),
    ("private-key", re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----")),
    (
        "hardcoded-env-secret",
        re.compile(
            r'(?i)(?:EXA_API_KEY|OPENAI_API_KEY|ANTHROPIC_API_KEY|GITHUB_TOKEN)\s*[:=]\s*["\']?[A-Za-z0-9_\-]{20,}["\']?'
        ),
    ),
]


@dataclass
class CheckResult:
    name: str
    status: str  # PASS, FAIL, SKIP, WARN
    durationMs: int
    detail: str = ""


def run_cmd(cmd: list[str], cwd: Path = ROOT, timeout: int = 120) -> tuple[int, str]:
    try:
        proc = subprocess.run(
            cmd,
            cwd=str(cwd),
            capture_output=True,
            text=True,
            timeout=timeout,
        )
        output = (proc.stdout + "\n" + proc.stderr).strip()
        return proc.returncode, output
    except subprocess.TimeoutExpired:
        return 124, f"Command timed out after {timeout}s: {' '.join(cmd)}"
    except FileNotFoundError:
        return 127, f"Command not found: {cmd[0]}"


def tail_output(text: str, max_chars: int = 1200) -> str:
    if len(text) <= max_chars:
        return text
    return "...(truncated)...\n" + text[-max_chars:]


def compute_workspace_fingerprint() -> str:
    hasher = hashlib.sha256()
    if (ROOT / ".git").exists():
        rc, out = run_cmd(["git", "status", "--porcelain=v1", "-uall"], timeout=10)
        if rc == 0:
            hasher.update(b"git-status\n")
            hasher.update(out.encode("utf-8", errors="replace"))
            _, head = run_cmd(["git", "rev-parse", "HEAD"], timeout=5)
            hasher.update(head.encode("utf-8", errors="replace"))
            for line in out.splitlines():
                path_part = line[3:].strip().split(" -> ")[-1]
                fpath = ROOT / path_part
                if fpath.is_file():
                    st = fpath.stat()
                    hasher.update(f"{path_part}:{st.st_size}:{st.st_mtime_ns}\n".encode())
            return "sha256:" + hasher.hexdigest()

    # Fallback when .git is not yet initialized
    for path in sorted(ROOT.rglob("*")):
        rel = path.relative_to(ROOT)
        if any(part in IGNORED_DIRS for part in rel.parts):
            continue
        if rel.parts[:2] == (".agents", "state"):
            continue
        if path.is_file():
            st = path.stat()
            hasher.update(f"{rel}:{st.st_size}:{st.st_mtime_ns}\n".encode())
    return "sha256:" + hasher.hexdigest()


def check_config_syntax() -> CheckResult:
    t0 = time.monotonic()
    errors: list[str] = []

    json_candidates = [
        ROOT / ".mcp.json",
        ROOT / "opencode.json",
        ROOT / ".claude" / "settings.json",
        ROOT / ".gemini" / "settings.json",
        ROOT / ".agents" / "hooks.json",
        ROOT / ".agents" / "mcp" / "servers.canonical.json",
        ROOT / ".agents" / "skills" / "MANIFEST.json",
        ROOT / "package.json",
        ROOT / "biome.json",
    ]
    for path in json_candidates:
        if path.exists():
            try:
                json.loads(path.read_text(encoding="utf-8"))
            except json.JSONDecodeError as exc:
                errors.append(f"{path.relative_to(ROOT)}: invalid JSON ({exc})")

    toml_candidates = [ROOT / ".codex" / "config.toml"]
    for path in toml_candidates:
        if path.exists():
            try:
                tomllib.loads(path.read_text(encoding="utf-8"))
            except tomllib.TOMLDecodeError as exc:
                errors.append(f"{path.relative_to(ROOT)}: invalid TOML ({exc})")

    ms = int((time.monotonic() - t0) * 1000)
    if errors:
        return CheckResult("config-syntax", "FAIL", ms, "\n".join(errors))
    return CheckResult("config-syntax", "PASS", ms, "All JSON/TOML configs valid")


def check_mcp_parity() -> CheckResult:
    t0 = time.monotonic()
    script = ROOT / "scripts" / "agents" / "sync-configs.py"
    if not script.exists():
        return CheckResult("mcp-parity", "SKIP", 0, "sync-configs.py not found")
    rc, out = run_cmd([sys.executable, str(script), "--check"], timeout=15)
    ms = int((time.monotonic() - t0) * 1000)
    if rc != 0:
        return CheckResult("mcp-parity", "FAIL", ms, tail_output(out))
    return CheckResult("mcp-parity", "PASS", ms, "Cross-agent MCP configs in sync")


def check_skills_integrity() -> CheckResult:
    t0 = time.monotonic()
    skills_dir = ROOT / ".agents" / "skills"
    if not skills_dir.exists():
        return CheckResult("skills-integrity", "SKIP", 0, ".agents/skills not present")

    errors: list[str] = []
    seen_names: dict[str, str] = {}
    count = 0

    for entry in sorted(skills_dir.iterdir()):
        if not entry.is_dir():
            continue
        skill_md = entry / "SKILL.md"
        if not skill_md.exists():
            errors.append(f".agents/skills/{entry.name}: missing SKILL.md")
            continue
        text = skill_md.read_text(encoding="utf-8", errors="replace")
        m = re.match(r"^---\s*\n(.*?)\n---", text, re.DOTALL)
        if not m:
            errors.append(f".agents/skills/{entry.name}/SKILL.md: missing YAML frontmatter")
            continue
        fm = m.group(1)
        has_name = re.search(r"^name\s*:", fm, re.MULTILINE)
        has_desc = re.search(r"^description\s*:", fm, re.MULTILINE)
        if not has_name or not has_desc:
            errors.append(
                f".agents/skills/{entry.name}/SKILL.md: frontmatter requires 'name' and 'description'"
            )
        else:
            name_val = has_name.string[has_name.end() :].splitlines()[0].strip().strip("\"'")
            if name_val in seen_names:
                errors.append(
                    f"Duplicate skill name '{name_val}' in {entry.name} and {seen_names[name_val]}"
                )
            seen_names[name_val] = entry.name
        count += 1

    claude_skills = ROOT / ".claude" / "skills"
    if claude_skills.exists():
        for link in sorted(claude_skills.iterdir()):
            if link.is_symlink() and not link.exists():
                errors.append(f"Broken symlink: .claude/skills/{link.name}")

    ms = int((time.monotonic() - t0) * 1000)
    if errors:
        return CheckResult("skills-integrity", "FAIL", ms, "\n".join(errors[:20]))
    return CheckResult("skills-integrity", "PASS", ms, f"{count} skills verified")


def check_secret_scan() -> CheckResult:
    t0 = time.monotonic()
    findings: list[str] = []
    scan_exts = {".json", ".toml", ".yaml", ".yml", ".go", ".ts", ".tsx", ".js", ".rs", ".sh", ".py", ".env"}

    for path in sorted(ROOT.rglob("*")):
        rel = path.relative_to(ROOT)
        if any(part in IGNORED_DIRS for part in rel.parts):
            continue
        if rel.parts[:2] in {(".agents", "skills"), (".agents", "state")}:
            continue
        if rel == Path("scripts/hooks/verify_task.py"):
            continue
        if not path.is_file() or path.suffix not in scan_exts:
            continue
        if path.stat().st_size > 1_000_000:
            continue
        content = path.read_text(encoding="utf-8", errors="replace")
        for label, pattern in SECRET_PATTERNS:
            if pattern.search(content):
                findings.append(f"{rel}: matched {label}")

    ms = int((time.monotonic() - t0) * 1000)
    if findings:
        return CheckResult("secret-scan", "FAIL", ms, "\n".join(findings[:20]))
    return CheckResult("secret-scan", "PASS", ms, "No plaintext secrets detected")


def check_go_stack() -> list[CheckResult]:
    if not (ROOT / "go.mod").exists():
        return [CheckResult("go-stack", "SKIP", 0, "go.mod not present yet")]

    results: list[CheckResult] = []
    for name, cmd in [
        ("go-vet", ["go", "vet", "./..."]),
        ("go-test-race", ["go", "test", "-race", "./..."]),
    ]:
        t0 = time.monotonic()
        rc, out = run_cmd(cmd, timeout=180)
        ms = int((time.monotonic() - t0) * 1000)
        results.append(CheckResult(name, "PASS" if rc == 0 else "FAIL", ms, tail_output(out) if rc else "OK"))

    if shutil.which("golangci-lint"):
        t0 = time.monotonic()
        rc, out = run_cmd(["golangci-lint", "run"], timeout=180)
        ms = int((time.monotonic() - t0) * 1000)
        results.append(
            CheckResult("golangci-lint", "PASS" if rc == 0 else "FAIL", ms, tail_output(out) if rc else "OK")
        )
    else:
        results.append(CheckResult("golangci-lint", "WARN", 0, "golangci-lint not installed in PATH"))

    if (ROOT / "cmd" / "vflow").exists():
        t0 = time.monotonic()
        rc, out = run_cmd(["go", "build", "-o", str(ROOT / "bin" / "vflow"), "./cmd/vflow"], timeout=120)
        ms = int((time.monotonic() - t0) * 1000)
        results.append(CheckResult("go-build", "PASS" if rc == 0 else "FAIL", ms, tail_output(out) if rc else "OK"))

    return results


def check_ts_bun_stack() -> list[CheckResult]:
    pkg_path = ROOT / "package.json"
    if not pkg_path.exists():
        return [CheckResult("ts-bun-stack", "SKIP", 0, "package.json not present yet")]

    try:
        scripts = json.loads(pkg_path.read_text(encoding="utf-8")).get("scripts", {})
    except json.JSONDecodeError:
        return [CheckResult("ts-bun-stack", "FAIL", 0, "Invalid package.json")]

    results: list[CheckResult] = []
    for script_name, check_name in [
        ("typecheck", "bun-typecheck"),
        ("check", "bun-biome-check"),
        ("test", "bun-test"),
    ]:
        if script_name not in scripts:
            results.append(CheckResult(check_name, "SKIP", 0, f"script '{script_name}' not defined"))
            continue
        t0 = time.monotonic()
        rc, out = run_cmd(["bun", "run", script_name], timeout=180)
        ms = int((time.monotonic() - t0) * 1000)
        results.append(CheckResult(check_name, "PASS" if rc == 0 else "FAIL", ms, tail_output(out) if rc else "OK"))
    return results


def check_rust_tauri_stack() -> CheckResult:
    cargo_toml = ROOT / "apps" / "desktop" / "src-tauri" / "Cargo.toml"
    if not cargo_toml.exists():
        return CheckResult("tauri-cargo-check", "SKIP", 0, "Tauri Cargo.toml not present yet")
    t0 = time.monotonic()
    has_dist = (ROOT / "apps" / "web" / "dist" / "index.html").exists()
    check_cmd = ["cargo", "check", "--manifest-path", str(cargo_toml)]
    if has_dist:
        check_cmd = ["cargo", "check", "--features", "custom-protocol", "--manifest-path", str(cargo_toml)]
    rc, out = run_cmd(check_cmd, timeout=180)
    if rc == 0:
        rc, test_out = run_cmd(["cargo", "test", "--manifest-path", str(cargo_toml)], timeout=180)
        out = out + "\n" + test_out
    ms = int((time.monotonic() - t0) * 1000)
    return CheckResult("tauri-cargo-check", "PASS" if rc == 0 else "FAIL", ms, tail_output(out) if rc else "OK")


def check_migrations_immutability() -> CheckResult:
    if not (ROOT / ".git").exists() or not (ROOT / "migrations").exists():
        return CheckResult("migrations-immutability", "SKIP", 0, "migrations/ or .git not present")
    t0 = time.monotonic()
    rc, out = run_cmd(["git", "diff", "--name-status", "HEAD", "--", "migrations/"], timeout=10)
    ms = int((time.monotonic() - t0) * 1000)
    if rc != 0:
        return CheckResult("migrations-immutability", "SKIP", ms, "No HEAD commit yet")
    violations = [line for line in out.splitlines() if line[:1] in {"M", "D", "R"}]
    if violations:
        return CheckResult(
            "migrations-immutability",
            "FAIL",
            ms,
            "Constitution E4 violation — committed migrations modified/deleted:\n" + "\n".join(violations),
        )
    return CheckResult("migrations-immutability", "PASS", ms, "Committed migrations untouched")


def check_modularity_advisory() -> CheckResult:
    t0 = time.monotonic()
    oversized: list[str] = []
    source_exts = {".go", ".ts", ".tsx", ".rs"}
    for path in sorted(ROOT.rglob("*")):
        rel = path.relative_to(ROOT)
        if any(part in IGNORED_DIRS for part in rel.parts):
            continue
        if rel.parts[:1] == (".agents",):
            continue
        if not path.is_file() or path.suffix not in source_exts:
            continue
        if any(path.name.endswith(s) for s in (".gen.go", ".sql.go", ".gen.ts")):
            continue
        lines = len(path.read_text(encoding="utf-8", errors="replace").splitlines())
        if lines > 500:
            oversized.append(f"{rel} ({lines} lines)")
    ms = int((time.monotonic() - t0) * 1000)
    if oversized:
        return CheckResult("modularity-advisory", "WARN", ms, "Files > 500 lines: " + ", ".join(oversized[:10]))
    return CheckResult("modularity-advisory", "PASS", ms, "All source files within 500-line guideline")


def load_cached_report() -> dict[str, Any] | None:
    if not REPORT_PATH.exists():
        return None
    try:
        return json.loads(REPORT_PATH.read_text(encoding="utf-8"))
    except json.JSONDecodeError:
        return None


def main() -> int:
    parser = argparse.ArgumentParser(description="Run V-Flow task verification gate")
    parser.add_argument("--force", action="store_true", help="Ignore cached fingerprint and run all checks")
    parser.add_argument("--json", action="store_true", help="Print JSON report to stdout")
    args = parser.parse_args()

    fingerprint = compute_workspace_fingerprint()
    if not args.force:
        cached = load_cached_report()
        if cached and cached.get("status") == "APPROVED" and cached.get("fingerprint") == fingerprint:
            cached["cached"] = True
            if args.json:
                print(json.dumps(cached, indent=2))
            else:
                print("VERIFICATION APPROVED (cached — no changes since last passing run)")
            return 0

    checks: list[CheckResult] = [
        check_config_syntax(),
        check_mcp_parity(),
        check_skills_integrity(),
        check_secret_scan(),
        *check_go_stack(),
        *check_ts_bun_stack(),
        check_rust_tauri_stack(),
        check_migrations_immutability(),
        check_modularity_advisory(),
    ]

    failures = [c for c in checks if c.status == "FAIL"]
    status = "REJECTED" if failures else "APPROVED"

    report: dict[str, Any] = {
        "status": status,
        "cached": False,
        "timestamp": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "fingerprint": fingerprint,
        "checks": [asdict(c) for c in checks],
        "errors": [{"check": f.name, "detail": f.detail} for f in failures],
    }

    STATE_DIR.mkdir(parents=True, exist_ok=True)
    REPORT_PATH.write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")

    if args.json:
        print(json.dumps(report, indent=2))
    else:
        print(f"VERIFICATION {status}")
        for c in checks:
            print(f"  [{c.status:4s}] {c.name} ({c.durationMs}ms)")
            if c.status in {"FAIL", "WARN"} and c.detail:
                for line in c.detail.splitlines()[:8]:
                    print(f"         {line}")

    return 0 if status == "APPROVED" else 1


if __name__ == "__main__":
    raise SystemExit(main())
