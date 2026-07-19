#!/usr/bin/env bash
# Local hot-reload dev loop:
#   - starts the stack (mqtt + web + simulator) with the dev override
#     (bind-mounted source, Flask debug)
#   - starts browser-sync, which proxies the Flask server and live-reloads /
#     injects CSS when anything under web/static changes.
#
# Usage:  ./scripts/dev.sh      (run from the repo root)
# Then open the browser-sync URL it prints (http://localhost:3000).
set -euo pipefail
cd "$(dirname "$0")/.."

echo "▶ starting stack (docker compose + dev override)…"
docker compose --profile sim up -d --build

echo "▶ installing dev deps (first run only)…"
npm install --no-audit --no-fund

echo "▶ starting browser-sync on http://localhost:3000 (proxying :8080)…"
echo "  edit web/static/* → the browser updates automatically."
npm run serve
