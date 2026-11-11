#!/usr/bin/env bash
# Sube una corrida al VPS y la ejecuta (diseño §1.1). Corre EN LA MAC.
# Uso: importar.sh <instalacion> <carpeta-csv> (--dry-run|--apply) --operator <nombre> [--host <ssh>]
set -euo pipefail
[[ $# -ge 4 ]] || { sed -n '3p' "$0" >&2; exit 2; }
INST="$1"; DIR="$2"; MODO="$3"; shift 3
HOST=lebytek-vps; OPERADOR=""
while [[ $# -gt 0 ]]; do
  case "$1" in
    --operator) [[ $# -ge 2 ]] || { echo "falta el valor de --operator" >&2; exit 2; }; OPERADOR="$2"; shift 2 ;;
    --host) [[ $# -ge 2 ]] || { echo "falta el valor de --host" >&2; exit 2; }; HOST="$2"; shift 2 ;;
    *) echo "opción desconocida $1" >&2; exit 2 ;;
  esac
done
[[ "$MODO" == --dry-run || "$MODO" == --apply ]] || { echo "modo: --dry-run o --apply" >&2; exit 2; }
[[ -n "$OPERADOR" ]] || { echo "falta --operator" >&2; exit 2; }
[[ "$INST" =~ ^[a-z0-9-]+$ ]] || { echo "instalación inválida" >&2; exit 2; }
[[ -f "$DIR/eventos.csv" && -f "$DIR/mapa.json" ]] || { echo "falta eventos.csv o mapa.json en $DIR" >&2; exit 2; }
CORRIDA="$(date -u +%Y%m%dT%H%M%SZ)"
REMOTO="/root/importaciones/$INST/$CORRIDA"
# shellcheck disable=SC2029 # instalación y corrida (ya validadas) se expanden aquí a propósito
ssh "$HOST" "install -d -m 700 /root/importaciones /root/importaciones/$INST $REMOTO"
scp -q "$DIR"/*.csv "$DIR/mapa.json" "$HOST:$REMOTO/"
# shellcheck disable=SC2029 # se expande aquí a propósito: %q ya citó al operador
ssh "$HOST" "bash /opt/citaagil/ops/scripts/ops/importar-remote.sh $INST $CORRIDA ${MODO#--} $(printf %q "$OPERADOR")"
