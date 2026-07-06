#!/usr/bin/env bash
# Smoke-tests the built docker image in app-only mode (no tailscale/traefik).
set -euo pipefail

RUNTIME="${CONTAINER_RUNTIME:-docker}"
HOST_PORT="${PORT:-18080}"
CONTAINER_NAME="transit-dashboard-smoke"

if ! command -v "$RUNTIME" >/dev/null 2>&1; then
  echo "FAIL: container runtime '$RUNTIME' not found on PATH" >&2
  exit 1
fi

cleanup() {
  "$RUNTIME" rm -f "$CONTAINER_NAME" >/dev/null 2>&1 || true
}
trap cleanup EXIT

echo "==> Building docker image (nix build .#dockerImage)"
img=$(nix build .#dockerImage --no-link --print-out-paths)

echo "==> Loading image into $RUNTIME"
loaded=$("$RUNTIME" load -i "$img" | sed -n 's/.*Loaded image: //p' | tail -1)
if [ -z "$loaded" ]; then
  echo "FAIL: could not determine loaded image name" >&2
  exit 1
fi
echo "    loaded image: $loaded"

echo "==> Starting container (app-only mode) on port $HOST_PORT"
cleanup
cid=$("$RUNTIME" run -d --name "$CONTAINER_NAME" -p "${HOST_PORT}:8000" "$loaded")
echo "    container id: $cid"

base_url="http://localhost:${HOST_PORT}"

echo "==> Waiting for server to become ready"
ready=""
for _ in $(seq 1 15); do
  if curl -sf -o /dev/null "$base_url/"; then
    ready=1
    break
  fi
  sleep 1
done

if [ -z "$ready" ]; then
  echo "FAIL: server did not become ready within 15s" >&2
  echo "----- container logs -----" >&2
  "$RUNTIME" logs "$CONTAINER_NAME" >&2 || true
  exit 1
fi

echo "==> Evidence: app-only mode log line"
"$RUNTIME" logs "$CONTAINER_NAME" 2>&1 | grep -i "app-only mode" || true

declare -a results=()
pass=0

check() {
  local desc="$1"
  local ok="$2"
  if [ "$ok" = "1" ]; then
    echo "PASS: $desc"
    results+=("PASS: $desc")
  else
    echo "FAIL: $desc"
    results+=("FAIL: $desc")
    pass=1
  fi
}

# / returns 200 with expected markers
index_body=$(curl -sf "$base_url/" || true)
index_status=$(curl -s -o /dev/null -w '%{http_code}' "$base_url/" || true)
if [ "$index_status" = "200" ]; then
  check "/ returns 200" 1
else
  check "/ returns 200 (got $index_status)" 0
fi

if printf '%s' "$index_body" | grep -q 'data-island="Locator"'; then
  check "/ body contains data-island=\"Locator\"" 1
else
  check "/ body contains data-island=\"Locator\"" 0
fi

if printf '%s' "$index_body" | grep -qE '/assets/client-[^"'\'']*\.js'; then
  check "/ body references /assets/client-*.js" 1
else
  check "/ body references /assets/client-*.js" 0
fi

# /api/board with no stops -> 400
board_status=$(curl -s -o /dev/null -w '%{http_code}' "$base_url/api/board" || true)
if [ "$board_status" = "400" ]; then
  check "/api/board (no params) returns 400" 1
else
  check "/api/board (no params) returns 400 (got $board_status)" 0
fi

# /styles.css -> 200
styles_status=$(curl -s -o /dev/null -w '%{http_code}' "$base_url/styles.css" || true)
if [ "$styles_status" = "200" ]; then
  check "/styles.css returns 200" 1
else
  check "/styles.css returns 200 (got $styles_status)" 0
fi

echo "==> Summary"
printf '%s\n' "${results[@]}"

if [ "$pass" != "0" ]; then
  echo "----- container logs -----" >&2
  "$RUNTIME" logs "$CONTAINER_NAME" >&2 || true
  echo "RESULT: FAIL"
  exit 1
fi

echo "RESULT: PASS"
