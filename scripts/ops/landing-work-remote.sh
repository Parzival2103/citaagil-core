#!/usr/bin/env bash
# Copia la carpeta de trabajo de landing a una corrida y llama a landing-remote.sh (diseño consola-landing §4).
# Uso: landing-work-remote.sh <instalacion> <dry-run|apply> <operador>
# Salida: propaga landing-remote (0/1/2/3); 2 uso; 1 sin contenido, symlink o fallo al copiar.
set -euo pipefail
OPS="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/ops/lib/comun.sh
source "$OPS/lib/comun.sh"
INST="${1:-}"; MODO="${2:-}"; OPERADOR="${3:-}"
[[ $# -eq 3 ]] || { sed -n '3p' "$0" >&2; exit 2; }
[[ "$INST" =~ ^[a-z0-9-]+$ ]] || { echo "instalación inválida" >&2; exit 2; }
[[ "$MODO" == dry-run || "$MODO" == apply ]] || { echo "modo inválido" >&2; exit 2; }
[[ -n "$OPERADOR" ]] || { echo "falta el operador" >&2; exit 2; }
dir_de "$INST" >/dev/null || { echo "no existe la instalación $INST" >&2; exit 2; }
WORK_ROOT="${LANDING_WORK_ROOT:-/root/landing-work}"
LANDING_ROOT="${LANDING_ROOT:-/root/landing}"
WORK="$WORK_ROOT/$INST"
[[ -f "$WORK/contenido.json" ]] || { echo "falta $WORK/contenido.json" >&2; exit 1; }
# No seguir symlinks controlados por el operador fuera del árbol.
if find "$WORK" -type l -print -quit | grep -q .; then
  echo "hay un enlace simbólico en $WORK; quítalo antes de simular o publicar" >&2
  exit 1
fi
CORRIDA="$(date -u +%Y%m%dT%H%M%SZ)"
DEST="$LANDING_ROOT/$INST/$CORRIDA"
install -d -m 700 "$LANDING_ROOT" "$LANDING_ROOT/$INST" "$DEST"
# Copia archivos regulares; cp -a preserva modos pero no debe haber symlinks (ya filtrados).
cp -a "$WORK/." "$DEST/"
exec bash "$OPS/landing-remote.sh" "$INST" "$CORRIDA" "$MODO" "$OPERADOR"
