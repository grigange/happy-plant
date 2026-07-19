#!/usr/bin/env bash
# Local dev loop:
#   - brings up the stack (mqtt + web + simulator) so the JSON API + live data exist
#   - runs the Vite dev server (React hot reload), which proxies /api → the web
#     container on :8080.
#
# Usage:  ./scripts/dev.sh      (run from the repo root)
# Then open the Vite URL it prints (http://localhost:5173).
set -euo pipefail
cd "$(dirname "$0")/.."

echo "▶ starting stack (docker compose + simulator)…"
docker compose --profile sim up -d --build

echo "▶ installing frontend deps (first run only)…"
npm --prefix web/frontend install --no-audit --no-fund

echo "▶ starting Vite dev server on http://localhost:5173 (proxying /api → :8080)…"
echo "  edit web/frontend/src/* → the browser hot-reloads."
npm --prefix web/frontend run dev
