#!/usr/bin/env bash
# Ensayo de restauración desde el hosting, lanzado desde tu Mac. Se ejecuta DESDE TU MÁQUINA.
# Uso: scripts/ops/ensayo-restauracion.sh --host <alias> <cliente> [AAAAMMDD]
# Sube antes los scripts del servidor (subir-ops.sh) y devuelve el código del ensayo.
set -euo pipefail
[[ "${1:-}" == --host && -n "${2:-}" && -n "${3:-}" ]] || { sed -n '2,3p' "$0" >&2; exit 2; }
HOST="$2" CLIENTE="$3" FECHA="${4:-}"
[[ $# -le 4 ]] || { sed -n '2,3p' "$0" >&2; exit 2; }
[[ -z "$FECHA" || "$FECHA" =~ ^[0-9]{8}$ ]] || { echo "fecha inválida: '$FECHA' (se espera AAAAMMDD)" >&2; exit 2; }
"$(dirname "$0")/subir-ops.sh" --host "$HOST"
# El ensayo corre aislado en el servidor (_ensayo-<cliente> con un COMPOSE_PROJECT_NAME válido);
# su código de salida es el de este script.
# shellcheck disable=SC2029 # cliente y fecha se expanden aquí a propósito: van al comando remoto
ssh "$HOST" "/opt/citaagil/ops/scripts/ops/ensayo-remote.sh '$CLIENTE' '$FECHA'"
