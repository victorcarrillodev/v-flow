#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT_DIR"

DAEMON_HOST="${VFLOW_DAEMON_HOST:-127.0.0.1}"
DAEMON_PORT="${VFLOW_DAEMON_PORT:-47890}"
WEB_PORT="${VFLOW_WEB_PORT:-5173}"
DAEMON_URL="http://${DAEMON_HOST}:${DAEMON_PORT}"
WEB_URL="http://127.0.0.1:${WEB_PORT}"

KEEP_DAEMON=0
for arg in "$@"; do
	case "$arg" in
		--keep-daemon)
			KEEP_DAEMON=1
			;;
		*)
			echo "Unknown option: $arg" >&2
			echo "Usage: $0 [--keep-daemon]" >&2
			exit 1
			;;
	esac
done

DAEMON_PID=""
VITE_PID=""

cleanup() {
	if [[ -n "$VITE_PID" ]] && kill -0 "$VITE_PID" 2>/dev/null; then
		kill "$VITE_PID" 2>/dev/null || true
		wait "$VITE_PID" 2>/dev/null || true
	fi
	if [[ "$KEEP_DAEMON" -eq 0 ]] && [[ -n "$DAEMON_PID" ]] && kill -0 "$DAEMON_PID" 2>/dev/null; then
		kill "$DAEMON_PID" 2>/dev/null || true
		wait "$DAEMON_PID" 2>/dev/null || true
	fi
}

trap cleanup EXIT INT TERM

# 1. Reuse running daemon or build and start it locally.
if curl -sf "${DAEMON_URL}/api/v1/health" >/dev/null 2>&1; then
	echo "[desktop-dev] Reusing running vflow daemon at ${DAEMON_URL}"
else
	echo "[desktop-dev] Building vflow daemon..."
	mkdir -p bin
	go build -o bin/vflow ./cmd/vflow
	echo "[desktop-dev] Starting vflow daemon at ${DAEMON_URL}..."
	./bin/vflow daemon --host "$DAEMON_HOST" --port "$DAEMON_PORT" &
	DAEMON_PID="$!"

	ready=0
	for _ in $(seq 1 75); do
		if ! kill -0 "$DAEMON_PID" 2>/dev/null; then
			echo "[desktop-dev] ERROR: vflow daemon exited unexpectedly" >&2
			exit 1
		fi
		if curl -sf "${DAEMON_URL}/api/v1/health" >/dev/null 2>&1; then
			ready=1
			break
		fi
		sleep 0.2
	done
	if [[ "$ready" -ne 1 ]]; then
		echo "[desktop-dev] ERROR: timed out waiting for ${DAEMON_URL}/api/v1/health" >&2
		exit 1
	fi
fi

# 2. Reuse running Vite dev server or start it locally.
if curl -sf "${WEB_URL}" >/dev/null 2>&1; then
	if curl -sf "${WEB_URL}" | grep -q "V-Flow"; then
		echo "[desktop-dev] Reusing running Vite dev server at ${WEB_URL}"
	else
		echo "[desktop-dev] ERROR: port ${WEB_PORT} is already in use by a non-V-Flow server" >&2
		exit 1
	fi
else
	echo "[desktop-dev] Starting Vite dev server at ${WEB_URL}..."
	VFLOW_DAEMON_URL="$DAEMON_URL" bun run --cwd apps/web dev -- --host 127.0.0.1 --port "$WEB_PORT" --strictPort &
	VITE_PID="$!"

	ready=0
	for _ in $(seq 1 100); do
		if ! kill -0 "$VITE_PID" 2>/dev/null; then
			echo "[desktop-dev] ERROR: Vite dev server exited unexpectedly" >&2
			exit 1
		fi
		if curl -sf "${WEB_URL}" >/dev/null 2>&1; then
			ready=1
			break
		fi
		sleep 0.2
	done
	if [[ "$ready" -ne 1 ]]; then
		echo "[desktop-dev] ERROR: timed out waiting for ${WEB_URL}" >&2
		exit 1
	fi
fi

# 3. Run Tauri desktop shell in foreground so trap cleanup runs on exit.
echo "[desktop-dev] Launching Tauri 2 desktop window..."
export VFLOW_DAEMON_URL="$DAEMON_URL"
export VFLOW_BIN="$ROOT_DIR/bin/vflow"
cargo run --manifest-path apps/desktop/src-tauri/Cargo.toml
