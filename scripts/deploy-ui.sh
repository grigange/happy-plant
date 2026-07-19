#!/usr/bin/env bash
# Fast UI deploy: push web/static to the Pi. No rebuild, no restart — the web
# container serves static from a bind-mount, so a hard browser refresh shows it.
#
# Usage:  ./scripts/deploy-ui.sh
# Override target:  PI=user@host ./scripts/deploy-ui.sh
set -euo pipefail
cd "$(dirname "$0")/.."

PI="${PI:-riu@192.168.1.140}"

echo "▶ pushing web/static → $PI:~/happy-plant/web/static …"
tar czf - -C web static | ssh -o BatchMode=yes "$PI" "cd ~/happy-plant/web && tar xzf -"

echo "✓ UI updated. Hard-refresh the dashboard (Ctrl/Cmd-Shift-R): http://192.168.1.140:8080"
