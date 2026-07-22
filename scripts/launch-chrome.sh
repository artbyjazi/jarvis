#!/usr/bin/env bash
# Launch a DEDICATED Chrome instance for the agent to drive (macOS/Linux parity of the .ps1).
# See launch-chrome.ps1 for the two hard requirements (separate profile; not your dashboard browser).
#
# Usage:  ./scripts/launch-chrome.sh

set -euo pipefail

PORT="${1:-9222}"
USER_DATA_DIR="${2:-$HOME/.jarvis-chrome}"

# Resolve Chrome binary per-OS.
if [[ "$OSTYPE" == "darwin"* ]]; then
  CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
else
  CHROME="$(command -v google-chrome || command -v google-chrome-stable || command -v chromium || true)"
fi

if [[ -z "${CHROME:-}" || ! -e "$CHROME" ]]; then
  echo "Chrome not found. Set the path manually in scripts/launch-chrome.sh." >&2
  exit 1
fi

# If CDP already answers, don't launch a duplicate.
if curl -sf "http://localhost:${PORT}/json/version" >/dev/null 2>&1; then
  echo "Chrome already running with CDP on port ${PORT}."
  exit 0
fi

mkdir -p "$USER_DATA_DIR"

echo "Launching agent Chrome (port ${PORT}, profile ${USER_DATA_DIR})..."
"$CHROME" \
  --remote-debugging-port="$PORT" \
  --user-data-dir="$USER_DATA_DIR" \
  --no-first-run \
  --no-default-browser-check \
  --new-window \
  about:blank &

echo "Agent Chrome started. Sign into your accounts in THIS window once."
