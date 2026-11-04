#!/usr/bin/env bash
# Retención del hosting: 14 diarios y 8 semanales (diseño V9 §4). Usa un remoto rclone local.
set -euo pipefail
command -v rclone >/dev/null || { echo "sin rclone: se omite"; exit 0; }
OPS="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"; trap 'rm -rf "$tmp"' EXIT
export RCLONE_CONFIG="$tmp/rclone.conf"
cat > "$RCLONE_CONFIG" <<EOF
[cifrado]
type = alias
remote = $tmp/hosting
EOF
mkdir -p "$tmp/hosting/c1/diarios" "$tmp/hosting/c1/semanales"
for d in $(seq -w 1 20); do touch "$tmp/hosting/c1/diarios/db-202611${d}T030000Z.dump"; done
for d in $(seq -w 1 10); do touch "$tmp/hosting/c1/semanales/db-2026${d}01T030000Z.dump"; done
# c2: instalación nueva, aún sin domingo; la carpeta `semanales/` no existe todavía.
mkdir -p "$tmp/hosting/c2/diarios"
for d in $(seq -w 1 18); do touch "$tmp/hosting/c2/diarios/db-202612${d}T030000Z.dump"; done
# shellcheck source=scripts/ops/backup.sh
BACKUP_SOLO_FUNCIONES=1 source "$OPS/backup.sh"
retencion_remota c1
[[ "$(find "$tmp/hosting/c1/diarios" -maxdepth 1 -type f | wc -l | tr -d ' ')" == 14 ]]
[[ "$(find "$tmp/hosting/c1/semanales" -maxdepth 1 -type f | wc -l | tr -d ' ')" == 8 ]]
[[ -f "$tmp/hosting/c1/diarios/db-20261120T030000Z.dump" && ! -f "$tmp/hosting/c1/diarios/db-20261106T030000Z.dump" ]]
[[ -f "$tmp/hosting/c1/semanales/db-20261001T030000Z.dump" && ! -f "$tmp/hosting/c1/semanales/db-20260101T030000Z.dump" ]]
# Sin `semanales/`, la retención no debe fallar (si fallara, `subir` no escribiría ULTIMA_SUBIDA).
if ! retencion_remota c2; then echo "FALLA: retencion_remota c2 devolvió error sin carpeta semanales"; exit 1; fi
[[ "$(find "$tmp/hosting/c2/diarios" -maxdepth 1 -type f | wc -l | tr -d ' ')" == 14 ]]
[[ -f "$tmp/hosting/c2/diarios/db-20261218T030000Z.dump" && ! -f "$tmp/hosting/c2/diarios/db-20261204T030000Z.dump" ]]
