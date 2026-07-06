#!/usr/bin/env bash
# Post-deploy healthcheck against the live tailnet URL (full tailscale+traefik+TLS stack).
set -euo pipefail

url="${1:-${HEALTHCHECK_URL:-}}"

if [ -z "$url" ]; then
  echo "Usage: $0 <url>" >&2
  echo "   or: HEALTHCHECK_URL=<url> $0" >&2
  exit 1
fi

retries="${HEALTHCHECK_RETRIES:-5}"
delay="${HEALTHCHECK_DELAY:-3}"

err_file=$(mktemp)
trap 'rm -f "$err_file"' EXIT

attempt=1
while [ "$attempt" -le "$retries" ]; do
  echo "==> Attempt $attempt/$retries: GET $url"
  if body=$(curl -sSL --fail-with-body "$url" 2>"$err_file"); then
    if printf '%s' "$body" | grep -qE 'transit-dashboard|data-island'; then
      echo "PASS: $url responded 200 with expected content"
      exit 0
    fi
    echo "    got 200 but body missing expected markers"
  else
    echo "    request failed: $(cat "$err_file" 2>/dev/null || true)"
  fi

  if [ "$attempt" -lt "$retries" ]; then
    sleep "$delay"
  fi
  attempt=$((attempt + 1))
done

echo "FAIL: $url did not pass healthcheck after $retries attempts" >&2
exit 1
