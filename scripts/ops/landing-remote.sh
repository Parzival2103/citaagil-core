#!/usr/bin/env bash
# Carga o apaga la página pública de una instalación EN EL SERVIDOR y borra la carpeta de la corrida (diseño §6).
# Uso: landing-remote.sh <instalacion> <corrida|-> <dry-run|apply|unpublish> <operador>
set -euo pipefail
OPS="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=scripts/ops/lib/comun.sh
source "$OPS/lib/comun.sh"
INST="${1:-}"; CORRIDA="${2:-}"; MODO="${3:-}"; OPERADOR="${4:-}"
# Solo las rutas se validan antes del `trap` que borra: una instalación o corrida vacía o con `..`
# apuntaría el `rm -rf` a otra carpeta. Con rutas válidas, cualquier salida borra la carpeta.
[[ "$INST" =~ ^[a-z0-9-]+$ ]] || { echo "instalación inválida" >&2; exit 2; }
CARPETA=""
if [[ "$MODO" != unpublish ]]; then
  [[ "$CORRIDA" =~ ^[0-9]{8}T[0-9]{6}Z$ ]] || { echo "corrida inválida" >&2; exit 2; }
  CARPETA="${LANDING_ROOT:-/root/landing}/$INST/$CORRIDA"
  trap 'rm -rf "$CARPETA"' EXIT
fi
[[ $# -eq 4 ]] || { sed -n '3p' "$0" >&2; exit 2; }
[[ "$MODO" == dry-run || "$MODO" == apply || "$MODO" == unpublish ]] || { echo "modo inválido" >&2; exit 2; }
[[ -n "$OPERADOR" ]] || { echo "falta el operador" >&2; exit 2; }
DIR="$(dir_de "$INST")" || { echo "no existe la instalación $INST" >&2; exit 2; }
if [[ "$MODO" != unpublish ]]; then
  [[ -d "$CARPETA" ]] || { echo "no existe $CARPETA" >&2; exit 2; }
  # El contenedor corre como `node` (Dockerfile: `USER node`, uid 1000 en la imagen oficial) y `tar`
  # extrajo con el uid de la Mac: sin esto, `landing load` da EACCES. Sigue en 0700 y bajo `/root`.
  CONTENEDOR_UID="${CONTENEDOR_UID:-1000}"
  CONTENEDOR_GID="${CONTENEDOR_GID:-$CONTENEDOR_UID}"
  chown -R "$CONTENEDOR_UID:$CONTENEDOR_GID" "$CARPETA"
  chmod 700 "$CARPETA"
fi
# Mismo candado que `upgrade`, `backup` y `restore`: nada cambia la imagen ni el esquema mientras se carga.
exec 9>"$DIR/.ops.lock"
flock -w 1800 9 || { echo "otra operación tiene el candado de $INST; intenta más tarde" >&2; exit 1; }
cd "$DIR"
if [[ "$MODO" == unpublish ]]; then
  # shellcheck disable=SC2016 # $1 lo expande el sh del contenedor
  dc run --rm --no-deps -T web sh -c 'pnpm -s cli landing unpublish --operator "$1"' _ "$OPERADOR"
  exit
fi
# shellcheck disable=SC2016 # $1 y $2 los expande el sh del contenedor
dc run --rm --no-deps -T -v "$CARPETA:/landing:ro" web \
  sh -c 'pnpm -s cli landing load --dir /landing "--$1" --operator "$2"' _ "$MODO" "$OPERADOR"
