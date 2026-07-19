#!/usr/bin/env bash
# Full deploy: back up the Pi, push all source (excluding dev-only + local
# files), then rebuild & restart the stack. Use this for backend, dependency,
# or docker-compose changes. For UI-only changes prefer ./scripts/deploy-ui.sh.
#
# Usage:  ./scripts/deploy.sh
# Override target:  PI=user@host ./scripts/deploy.sh
set -euo pipefail
cd "$(dirname "$0")/.."

PI="${PI:-riu@192.168.1.140}"
# TS="$(date +%Y%m%d-%H%M%S)"

# echo "▶ backing up current Pi copy → ~/happy-plant-backup-$TS.tgz …"
# ssh -o BatchMode=yes "$PI" \
#   "tar czf ~/happy-plant-backup-$TS.tgz --exclude='happy-plant/mosquitto/data' -C ~ happy-plant"

echo "▶ pushing source → $PI:~/happy-plant …"
tar czf - \
  --exclude='.git' \
  --exclude='.env' \
  --exclude='__pycache__' --exclude='*.pyc' \
  --exclude='*.db' --exclude='*.db-wal' --exclude='*.db-shm' \
  --exclude='node_modules' \
  --exclude='docker-compose.override.yml' \
  --exclude='mosquitto/data' --exclude='mosquitto/log' \
  . | ssh -o BatchMode=yes "$PI" "cd ~/happy-plant && tar xzf -"

echo "▶ rebuild + restart on the Pi …"
ssh -o BatchMode=yes "$PI" "cd ~/happy-plant && docker compose --profile sim up -d --build"

echo "✓ Full deploy done → http://192.168.1.140:8080"
