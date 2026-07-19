#!/usr/bin/env bash
# Fast UI deploy: build the React app locally and copy the bundle straight into
# the running web container on the Pi — no image rebuild, no restart. Flask
# serves the new files on the next request; hard-refresh the browser.
#
# (For a full/clean deploy instead, rebuild the image: `docker compose up -d --build web`.)
#
# Usage:  ./scripts/deploy-ui.sh
# Override target:  PI=user@host ./scripts/deploy-ui.sh
set -euo pipefail
cd "$(dirname "$0")/.."

PI="${PI:-riu@192.168.1.140}"

echo "▶ building frontend (web/frontend → dist)…"
npm --prefix web/frontend install --no-audit --no-fund
npm --prefix web/frontend run build

echo "▶ copying dist → plant_web:/app/frontend/dist on $PI …"
# docker cp reads a tar archive from stdin and extracts it into the target dir.
tar cf - -C web/frontend/dist . \
  | ssh -C -o BatchMode=yes "$PI" "docker cp - plant_web:/app/frontend/dist"

echo "✓ UI updated. Hard-refresh the dashboard (Ctrl/Cmd-Shift-R): http://192.168.1.140:8080"
